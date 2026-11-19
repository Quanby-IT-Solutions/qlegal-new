import { HttpException, Injectable, Logger } from "@nestjs/common"
import { and, eq, isNull } from "drizzle-orm"
import type { Response } from "express"

import {
	documentReviewRequestFiles,
	documentReviewRequests,
	enpProfiles,
	meetingSignatureRequests,
	quicksignProjects,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { DocusignEsignService } from "@/services/docusign/docusign-esign.service"
import { db } from "@/common/database/database.client"
import { doconchainOrgEmailFallback, usesDocusignForLiveSigning } from "@/config/env.config"
import { FilesService } from "@/modules/v1/files/files.service"
import { revealQsignDocumentPassword } from "@/modules/v1/qsign-document-access/lib/document-access-password"
import { findQsignDocumentAccessForProject } from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import {
	recordQsignDocumentOpenForProject,
	type QsignDocumentAccessChannel,
} from "@/modules/v1/qsign-document-access/lib/record-qsign-document-access"
import { ensureReviewFileQuicksignLink } from "@/modules/v1/quicksign/lib/ensure-review-quicksign-link"
import {
	presignedRequiresEnpDoconchainSigning,
	resolveQuicksignSigningModeFromReview,
} from "@/modules/v1/quicksign/lib/resolve-quicksign-signing-mode"
import { pdfBufferLooksEncrypted } from "@/utils/decrypt-doconchain-pdf"
import {
	isAcceptableSealedNotarizedPdf,
	pdfHasBlankNotarialTemplateLines,
	pdfHasDoconchainSealedExportEvidence,
	pdfHasQlegalFooterWithoutDoconchainSeal,
	pdfLooksLikeDoconchainCertificateOfCompletion,
} from "@/utils/doconchain-sealed-pdf-heuristic"

import { IntegratedNotarizedBundleService } from "./integrated-notarized-bundle.service"

/** User-facing copy when the sealed PDF is still publishing (D2 — no vendor names). */
const NOTARIZED_PDF_NOT_READY_MESSAGE =
	"Please wait, your document is still processing. We will notify you once your document is ready."

/** One vault download per run. DocOnChain stores a new PDF on every download GET. */
const ARCHIVE_RETRY_DELAYS_MS = [0]
/** After one vault download, ignore further archive requests for this project. */
const ARCHIVE_DOWNLOAD_COOLDOWN_MS = 6 * 60 * 60_000
/** View/Download — same wait/archive loop for every QuickSign document (doc 1, doc 2, …). */
const VIEW_RESOLVE_RETRY_DELAYS_MS = ARCHIVE_RETRY_DELAYS_MS.slice(0, 6)
/**
 * Notarial book / registry — documents are already sealed; avoid multi-minute nested waits that
 * leave the UI stuck on "Loading PDF…". One vault pass + two short retries is enough.
 */
const REGISTRY_VIEW_RESOLVE_RETRY_DELAYS_MS = [0, 2_000, 5_000] as const
/** Meeting poll: skip heavy DocOnChain vault probes between attempts. */
const NOTARIZED_PROBE_COOLDOWN_MS = 45_000

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

function safePdfName(title: string): string {
	const base = title
		.trim()
		.replace(/[^\w.\- ]+/g, "_")
		.slice(0, 120)
	return base.length > 0 ? `${base}.pdf` : "notarized-document.pdf"
}

@Injectable()
export class NotarizedPdfArchiveService {
	private readonly log = new Logger(NotarizedPdfArchiveService.name)
	private readonly activeJobs = new Set<string>()
	/** Avoid re-hitting DocOnChain on every meeting poll after a background archive pass finishes. */
	private readonly archivePollCooldownUntil = new Map<string, number>()
	private readonly notarizedProbeCache = new Map<string, { until: number; ready: boolean }>()
	private readonly archivedListeners = new Map<string, Array<() => void | Promise<void>>>()

	constructor(
		private readonly files: FilesService,
		private readonly dc: DoconchainAdapterService,
		private readonly docusign: DocusignEsignService,
		private readonly integratedBundle: IntegratedNotarizedBundleService
	) {}

	/**
	 * Background job: fetch from DocOnChain vault and copy into our object storage (idempotent).
	 * `onArchived` runs once a readable sealed copy is stored (immediately when one already is).
	 */
	scheduleArchiveToS3(
		projectId: string,
		opts?: {
			force?: boolean
			/** project.completed: download once even if an earlier attempt already used the vault gap. */
			webhookFetch?: boolean
			onArchived?: () => void | Promise<void>
		}
	): void {
		if (opts?.onArchived && !this.archivedListeners.has(projectId)) {
			this.archivedListeners.set(projectId, [opts.onArchived])
		}
		if (this.activeJobs.has(projectId)) return
		const cooldownUntil = this.archivePollCooldownUntil.get(projectId) ?? 0
		// A vault download writes a new file on DocOnChain. Only the completed webhook may bypass.
		if (!opts?.webhookFetch && Date.now() < cooldownUntil) return
		this.activeJobs.add(projectId)
		void this.maybeScheduleArchive(projectId, opts).catch(e => {
			this.activeJobs.delete(projectId)
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`Notarized PDF S3 archive schedule failed project=${projectId}: ${msg.slice(0, 280)}`
			)
		})
	}

	private notifyArchived(projectId: string): void {
		const listeners = this.archivedListeners.get(projectId)
		if (!listeners?.length) return
		this.archivedListeners.delete(projectId)
		for (const listener of listeners) {
			void Promise.resolve()
				.then(listener)
				.catch(e => {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(
						`Notarized PDF archived listener failed project=${projectId}: ${msg.slice(0, 200)}`
					)
				})
		}
	}

	private async maybeScheduleArchive(
		projectId: string,
		opts?: { force?: boolean; webhookFetch?: boolean }
	): Promise<void> {
		const [existing] = await db
			.select({
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (existing?.notarizedFileObjectId) {
			const stored = await this.files.readStoredFileBuffer(existing.notarizedFileObjectId)
			if (this.isValidPdfBuffer(stored) && !this.isUnusableStoredNotarizedPdf(stored)) {
				this.activeJobs.delete(projectId)
				this.notifyArchived(projectId)
				return
			}
		}

		this.log.log(
			`[DC-WEBHOOK] archive job start quicksign=${projectId} project_uuid=${existing?.doconchainProjectUuid ?? "-"} force=${opts?.force === true}`
		)
		void this.runArchiveJob(projectId, opts?.webhookFetch === true).catch(e => {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Notarized PDF S3 archive failed project=${projectId}: ${msg.slice(0, 280)}`)
		})
	}

	private async runArchiveJob(projectId: string, fromWebhook = false): Promise<void> {
		try {
			// The vault item can land a few seconds after project.completed. One follow-up, then stop.
			const delays = fromWebhook ? ([0, 8_000] as const) : ARCHIVE_RETRY_DELAYS_MS
			for (const [i, delay] of delays.entries()) {
				if (delay > 0) await sleep(delay)
				this.log.log(
					`[DC-WEBHOOK] archive attempt ${i + 1}/${delays.length} quicksign=${projectId}`
				)
				const fileId = await this.archiveQuicksignProjectPdf(projectId, undefined, {
					bypassDownloadGap: fromWebhook,
				})
				if (fileId) {
					this.archivePollCooldownUntil.set(projectId, Date.now() + ARCHIVE_DOWNLOAD_COOLDOWN_MS)
					this.log.log(`[DC-WEBHOOK] notarized PDF stored quicksign=${projectId} file=${fileId}`)
					this.notifyArchived(projectId)
					return
				}
			}
			this.archivePollCooldownUntil.set(projectId, Date.now() + 60_000)
			this.log.warn(`[DC-WEBHOOK] archive gave up after retries quicksign=${projectId}`)
			this.archivedListeners.delete(projectId)
		} finally {
			this.activeJobs.delete(projectId)
		}
	}

	/**
	 * Copy sealed PDF bytes into `file_objects` / S3 and link on `quicksign_projects.notarized_file_object_id`.
	 * Returns the file object id when stored (existing or new).
	 */
	/** Stored sealed copy only. Does not call DocOnChain. */
	async readStoredNotarizedPdfBytes(projectId: string): Promise<Buffer | null> {
		const qsign = await this.readQsignStoredPackage(projectId)
		if (qsign.applies) return qsign.bytes
		const [row] = await db
			.select({ notarizedFileObjectId: quicksignProjects.notarizedFileObjectId })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (!row?.notarizedFileObjectId) return null
		const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
		return this.isValidPdfBuffer(stored) ? stored : null
	}

	async archiveQuicksignProjectPdf(
		projectId: string,
		pdf?: Buffer,
		opts?: { bypassDownloadGap?: boolean }
	): Promise<string | null> {
		const [row] = await db
			.select({
				id: quicksignProjects.id,
				enpUserId: quicksignProjects.enpUserId,
				title: quicksignProjects.title,
				status: quicksignProjects.status,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				signingMode: quicksignProjects.signingMode,
				signingProvider: quicksignProjects.signingProvider,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)

		if (row?.signingProvider === "qsign") return row.notarizedFileObjectId
		if (!row?.doconchainProjectUuid?.trim()) return null
		const requireReadableSeal = this.shouldRequireReadableSeal(row)
		const trustPublished = row.status === "completed"
		if (row.notarizedFileObjectId) {
			const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
			if (
				this.isValidPdfBuffer(stored) &&
				this.isCompletedNotarizedPdfBytes(stored, { requireReadableSeal })
			) {
				return row.notarizedFileObjectId
			}
			if (
				trustPublished &&
				this.isValidPdfBuffer(stored) &&
				!this.isUnusableStoredNotarizedPdf(stored)
			) {
				return row.notarizedFileObjectId
			}
			if (this.isUnusableStoredNotarizedPdf(stored)) {
				await this.clearInvalidStoredNotarizedPdf(projectId)
			} else if (this.isValidPdfBuffer(stored)) {
				// Keep non-interim archives even when seal text is not latin1-scannable.
				return row.notarizedFileObjectId
			} else {
				await this.clearInvalidStoredNotarizedPdf(projectId)
			}
		}

		const [enp] = await db
			.select({
				subOrgId: enpProfiles.subOrgId,
				email: users.email,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, row.enpUserId))
			.limit(1)

		if (!enp?.subOrgId || !enp.email) {
			this.log.warn(
				`[DC-WEBHOOK] archive skipped quicksign=${projectId}: ENP has no sub-org or email`
			)
			return null
		}

		let bytes = pdf
		if (!bytes?.length) {
			if (usesDocusignForLiveSigning(row.signingMode)) {
				try {
					bytes = await this.docusign.downloadCombinedPdf(row.doconchainProjectUuid.trim())
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.debug(
						`Notarized PDF archive DocuSign fetch skipped project=${projectId}: ${msg.slice(0, 160)}`
					)
					return null
				}
			} else {
				// DocOnChain only vaults completed projects; completion arrives via webhook or signer sync.
				if (row.status !== "completed") {
					this.log.log(
						`[DC-WEBHOOK] archive skipped quicksign=${projectId}: local status=${row.status} (waiting for project.completed)`
					)
					return null
				}
				try {
					this.archivePollCooldownUntil.set(projectId, Date.now() + ARCHIVE_DOWNLOAD_COOLDOWN_MS)
					bytes =
						(await this.fetchFromDoconchainVault(
							enp.email,
							{
								id: row.id,
								doconchainProjectUuid: row.doconchainProjectUuid.trim(),
							},
							{ bypassDownloadGap: opts?.bypassDownloadGap === true }
						)) ?? undefined
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(
						`[DC-WEBHOOK] vault fetch error quicksign=${projectId}: ${msg.slice(0, 160)}`
					)
					return null
				}
			}
		}
		if (!bytes?.length) return null
		if (usesDocusignForLiveSigning(row.signingMode)) {
			if (!this.isValidPdfBuffer(bytes)) return null
		} else if (this.isUnusableStoredNotarizedPdf(bytes)) {
			this.log.warn(
				`[DC-WEBHOOK] vault PDF rejected quicksign=${projectId}: unusable/interim copy bytes=${bytes.length}`
			)
			return null
		} else if (!trustPublished && !pdfHasDoconchainSealedExportEvidence(bytes)) {
			this.log.warn(
				`[DC-WEBHOOK] vault PDF rejected quicksign=${projectId}: no notarial seal found bytes=${bytes.length}`
			)
			return null
		}

		const { fileObjectId } = await this.files.uploadNotarizedPdfBuffer({
			subOrgId: enp.subOrgId,
			ownerUserId: row.enpUserId,
			buffer: bytes,
			originalName: safePdfName(row.title),
		})

		const now = new Date()
		const [linked] = await db
			.update(quicksignProjects)
			.set({ notarizedFileObjectId: fileObjectId, updatedAt: now })
			.where(
				and(eq(quicksignProjects.id, projectId), isNull(quicksignProjects.notarizedFileObjectId))
			)
			.returning({ notarizedFileObjectId: quicksignProjects.notarizedFileObjectId })

		if (linked?.notarizedFileObjectId) {
			return linked.notarizedFileObjectId
		}

		// Another request archived first — reuse that file; do not keep a duplicate upload.
		const [winner] = await db
			.select({ notarizedFileObjectId: quicksignProjects.notarizedFileObjectId })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (winner?.notarizedFileObjectId) {
			await this.files.softDeleteById(fileObjectId).catch(() => undefined)
			return winner.notarizedFileObjectId
		}

		return fileObjectId
	}

	/**
	 * Shared View/Download path for meeting session and registry — same resolution order.
	 */
	/**
	 * Pre-signed uploads that skip ENP DocOnChain signing still serve the principal's original PDF.
	 */
	private servesPreSignedOriginalPdf(row: {
		signingMode: string
		doconchainProjectUuid?: string | null
		plotCompletedAt?: Date | null
	}): boolean {
		return row.signingMode === "pre_signed" && !presignedRequiresEnpDoconchainSigning(row)
	}

	private isPreSignedProject(row: { signingMode: string }): boolean {
		return row.signingMode === "pre_signed"
	}

	private async loadQuicksignPdfContext(quicksignProjectId: string) {
		await ensureReviewFileQuicksignLink(quicksignProjectId)

		const [row] = await db
			.select({
				id: quicksignProjects.id,
				enpUserId: quicksignProjects.enpUserId,
				title: quicksignProjects.title,
				status: quicksignProjects.status,
				signingMode: quicksignProjects.signingMode,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				plotCompletedAt: quicksignProjects.plotCompletedAt,
				documentPassword: quicksignProjects.documentPassword,
				signingProvider: quicksignProjects.signingProvider,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, quicksignProjectId))
			.limit(1)

		if (!row) return null

		const [reviewLink] = await db
			.select({
				fileSigningMode: documentReviewRequestFiles.signingMode,
				fileNotarizationType: documentReviewRequestFiles.notarizationType,
				reviewSigningMode: documentReviewRequests.signingMode,
				notarizationType: documentReviewRequests.notarizationType,
			})
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(eq(documentReviewRequestFiles.quicksignProjectId, quicksignProjectId))
			.limit(1)

		const effectiveSigningMode = reviewLink
			? resolveQuicksignSigningModeFromReview(
					reviewLink.fileSigningMode ?? reviewLink.reviewSigningMode,
					reviewLink.fileNotarizationType ?? reviewLink.notarizationType ?? "acknowledgment"
				)
			: row.signingMode

		if (effectiveSigningMode !== row.signingMode) {
			await db
				.update(quicksignProjects)
				.set({ signingMode: effectiveSigningMode, updatedAt: new Date() })
				.where(eq(quicksignProjects.id, row.id))
		}

		return { ...row, signingMode: effectiveSigningMode }
	}

	private async readPreSignedOriginalPdfBytes(
		documentFileObjectId: string
	): Promise<Buffer | null> {
		const stored = await this.files.readStoredFileBuffer(documentFileObjectId)
		return this.isValidPdfBuffer(stored) ? stored : null
	}

	/**
	 * Shared resolve path for every QuickSign project: stored copy → DocOnChain → archive to S3.
	 * Doc 1 and doc 2+ use the same loop (doc 1 often hits stored copy on the first attempt).
	 */
	async awaitResolvedNotarizedPdfBytes(
		quicksignProjectId: string,
		opts?: {
			beforeAttempt?: () => Promise<void>
			/** Override retry delays (registry uses a shorter list). */
			retryDelaysMs?: readonly number[]
			/** Read only the stored copy; never call DocOnChain. */
			storedOnly?: boolean
		}
	): Promise<Buffer | null> {
		const qsign = await this.readQsignStoredPackage(quicksignProjectId)
		if (qsign.applies) return qsign.bytes

		const delays = opts?.retryDelaysMs ?? VIEW_RESOLVE_RETRY_DELAYS_MS
		for (const delay of delays) {
			if (delay > 0) await sleep(delay)
			if (!opts?.storedOnly) await opts?.beforeAttempt?.()

			const row = await this.loadQuicksignPdfContext(quicksignProjectId)
			if (!row) return null

			if (this.servesPreSignedOriginalPdf(row)) {
				const original = await this.readPreSignedOriginalPdfBytes(row.documentFileObjectId)
				if (original?.length) return original
				continue
			}

			const projectUuid = row.doconchainProjectUuid?.trim()
			if (!projectUuid) continue

			const requireReadableSeal = this.shouldRequireReadableSeal(row)
			const trustPublished = row.status === "completed"

			if (row.notarizedFileObjectId) {
				try {
					const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
					if (this.isCompletedNotarizedPdfBytes(stored, { requireReadableSeal })) return stored
					// Keep archived bytes for completed acts even when seal text is compressed —
					// clearing them causes notarial-book View to hang retrying DocOnChain forever.
					if (
						trustPublished &&
						this.isValidPdfBuffer(stored) &&
						!this.isUnusableStoredNotarizedPdf(stored)
					) {
						return stored
					}
					if (this.isUnusableStoredNotarizedPdf(stored)) {
						await this.clearInvalidStoredNotarizedPdf(quicksignProjectId)
					}
				} catch {
					await this.clearInvalidStoredNotarizedPdf(quicksignProjectId).catch(() => undefined)
				}
			}

			if (opts?.storedOnly) continue

			if (usesDocusignForLiveSigning(row.signingMode)) {
				const fromDs = await this.fetchDocusignCombinedPdf(projectUuid)
				if (fromDs) return fromDs
				continue
			}

			this.scheduleArchiveToS3(quicksignProjectId, { force: true })
		}

		return null
	}

	async streamQuicksignIntegratedNotarizedBundle(
		quicksignProjectId: string,
		res: Response,
		opts?: {
			download?: boolean
			beforeResolveAttempt?: () => Promise<void>
			actNumber?: string | null
			documentCode?: string | null
			title?: string | null
			allowPasswordDecrypt?: boolean
		}
	): Promise<void> {
		const row = await this.loadQuicksignPdfContext(quicksignProjectId)

		if (!row) {
			throw new HttpException(
				{
					message: "QuickSign project not found.",
					error: { code: "NOT_FOUND", message: "QuickSign project not found." },
				},
				404
			)
		}

		if (row.signingProvider === "qsign") {
			const stored = await this.readQsignStoredPackage(quicksignProjectId)
			if (!stored.bytes?.length) {
				throw new HttpException(
					{
						message: NOTARIZED_PDF_NOT_READY_MESSAGE,
						error: {
							code: "NOTARIZED_PDF_NOT_READY",
							message: NOTARIZED_PDF_NOT_READY_MESSAGE,
						},
					},
					425
				)
			}
			const bundle = await this.integratedBundle.buildBundle({
				notarizedPdf: stored.bytes,
				certificateOfCompletionPdf: null,
				notarialCertificatePdf: null,
				// An encrypted qsign package is our own: the bundle (a review copy) always gets
				// its password, so turning QSIGN_ENCRYPT_NOTARIZED_PDF on breaks no bundle route.
				documentPassword:
					stored.password ??
					(opts?.allowPasswordDecrypt ? (row.documentPassword ?? null) : null),
				allowPasswordDecrypt: Boolean(stored.password) || opts?.allowPasswordDecrypt === true,
				title: opts?.title?.trim() || row.title || "notarized-document",
				actNumber: opts?.actNumber ?? null,
				documentCode: opts?.documentCode ?? null,
				doconchainProjectUuid: null,
			})
			this.dc.streamPdfBufferToExpressResponse(res, bundle.bytes, {
				asAttachment: opts?.download === true,
				filename: bundle.filename,
			})
			return
		}

		const notarizedPdf = await this.awaitResolvedNotarizedPdfBytes(quicksignProjectId, {
			beforeAttempt: opts?.beforeResolveAttempt,
		})
		if (!notarizedPdf?.length) {
			throw new HttpException(
				{
					message: NOTARIZED_PDF_NOT_READY_MESSAGE,
					error: {
						code: "NOTARIZED_PDF_NOT_READY",
						message: NOTARIZED_PDF_NOT_READY_MESSAGE,
					},
				},
				425
			)
		}

		const projectUuid = row.doconchainProjectUuid?.trim() || null
		const certificateOfCompletionPdf = projectUuid
			? await this.fetchCertificateOfCompletionPdfBestEffort(row.enpUserId, projectUuid)
			: null

		const bundle = await this.integratedBundle.buildBundle({
			notarizedPdf,
			certificateOfCompletionPdf,
			notarialCertificatePdf: null,
			documentPassword: opts?.allowPasswordDecrypt ? (row.documentPassword ?? null) : null,
			allowPasswordDecrypt: opts?.allowPasswordDecrypt === true,
			title: opts?.title?.trim() || row.title || "notarized-document",
			actNumber: opts?.actNumber ?? null,
			documentCode: opts?.documentCode ?? null,
			doconchainProjectUuid: projectUuid,
		})

		this.dc.streamPdfBufferToExpressResponse(res, bundle.bytes, {
			asAttachment: opts?.download === true,
			filename: bundle.filename,
		})
	}

	private async fetchCertificateOfCompletionPdfBestEffort(
		enpUserId: string,
		projectUuid: string
	): Promise<Buffer | null> {
		try {
			const [enp] = await db
				.select({ email: users.email })
				.from(enpProfiles)
				.innerJoin(users, eq(users.id, enpProfiles.userId))
				.where(eq(enpProfiles.userId, enpUserId))
				.limit(1)

			if (!enp?.email?.trim()) return null

			const tokens = await this.listDoconchainTokenCandidates(enp.email)
			for (const token of tokens) {
				try {
					const certificate = await this.dc.fetchCertificateOfCompletionPdfBytes({
						token,
						projectUuid,
						verificationUuid: null,
						certificateUrl: null,
					})
					if (certificate?.length) return certificate
				} catch (error) {
					const msg = error instanceof Error ? error.message : String(error)
					this.log.warn(
						`Integrated bundle certificate fetch skipped project=${projectUuid}: ${msg.slice(0, 180)}`
					)
				}
			}
		} catch (error) {
			const msg = error instanceof Error ? error.message : String(error)
			this.log.warn(
				`Integrated bundle certificate lookup skipped project=${projectUuid}: ${msg.slice(0, 180)}`
			)
		}
		return null
	}

	/** Inline View: pass DocOnChain open-password to the web PDF.js viewer (do not re-save bytes — breaks signatures). */
	private streamNotarizedPdfBytes(
		res: Response,
		pdf: Buffer,
		row: { documentPassword?: string | null },
		streamOpts: { asAttachment: boolean; filename: string }
	): void {
		const password = row.documentPassword?.trim() || undefined
		if (password && !pdfBufferLooksEncrypted(pdf)) {
			this.log.warn(
				`Notarized PDF stream: document_password is set but PDF has no /Encrypt dictionary (${streamOpts.filename})`
			)
		}
		this.dc.streamPdfBufferToExpressResponse(res, pdf, {
			...streamOpts,
			documentPasswordForViewer: !streamOpts.asAttachment ? password : undefined,
		})
	}

	async streamQuicksignNotarizedPdf(
		quicksignProjectId: string,
		res: Response,
		opts?: {
			download?: boolean
			beforeResolveAttempt?: () => Promise<void>
			/** Shorter resolve loop for notarial-book View/Download. */
			registryResolve?: boolean
			/**
			 * Meeting / QuickSign / client notarized page. One vault save if the file is not stored yet,
			 * then stream our copy. Not a poll.
			 */
			quickResolve?: boolean
			onStored?: () => void | Promise<void>
			/** Where a qsign open is logged from in the document access history. */
			accessChannel?: QsignDocumentAccessChannel
		}
	): Promise<void> {
		const row = await this.loadQuicksignPdfContext(quicksignProjectId)

		if (!row) {
			throw new HttpException(
				{
					message: "QuickSign project not found.",
					error: { code: "NOT_FOUND", message: "QuickSign project not found." },
				},
				404
			)
		}

		const projectUuid = row.doconchainProjectUuid?.trim()
		const streamOpts = {
			asAttachment: opts?.download === true,
			filename: "notarized-document.pdf",
		}
		const retryDelaysMs = opts?.registryResolve ? REGISTRY_VIEW_RESOLVE_RETRY_DELAYS_MS : undefined

		if (row.signingProvider === "qsign") {
			const stored = await this.readQsignStoredPackage(quicksignProjectId)
			if (stored.bytes?.length) {
				await opts?.onStored?.()
				// Inline views of an encrypted package unlock in the in-app pdf.js viewer through
				// `X-Qlegal-Document-Password`, exactly like a DocOnChain `document_password`.
				this.streamNotarizedPdfBytes(
					res,
					stored.bytes,
					{ documentPassword: stored.password ?? row.documentPassword },
					streamOpts
				)
				// Every in-app open of a qsign package lands in its access history (who, role,
				// IP, device, edge location). Best-effort and after the bytes are sent.
				void recordQsignDocumentOpenForProject({
					projectId: quicksignProjectId,
					event: opts?.download === true ? "downloaded" : "opened",
					channel: opts?.accessChannel ?? "quicksign",
					req: res.req,
				})
				return
			}
			throw new HttpException(
				{
					message: NOTARIZED_PDF_NOT_READY_MESSAGE,
					error: {
						code: "NOTARIZED_PDF_NOT_READY",
						message: NOTARIZED_PDF_NOT_READY_MESSAGE,
					},
				},
				425
			)
		}

		if (this.servesPreSignedOriginalPdf(row)) {
			const original = await this.readPreSignedOriginalPdfBytes(row.documentFileObjectId)
			if (original?.length) {
				this.streamNotarizedPdfBytes(res, original, row, streamOpts)
				return
			}
			throw new HttpException(
				{
					message: "The pre-signed document file could not be loaded.",
					error: {
						code: "NOT_FOUND",
						message: "The pre-signed document file could not be loaded.",
					},
				},
				404
			)
		}

		if (!projectUuid) {
			throw new HttpException(
				{
					message: "DocOnChain project is required for this notarized document.",
					error: { code: "BAD_REQUEST", message: "DocOnChain project is required." },
				},
				400
			)
		}

		const pdfBytes =
			opts?.quickResolve || opts?.registryResolve
				? await this.ensureStoredNotarizedPdfBytes(quicksignProjectId)
				: await this.awaitResolvedNotarizedPdfBytes(quicksignProjectId, {
						beforeAttempt: opts?.beforeResolveAttempt,
						retryDelaysMs,
					})

		if (pdfBytes?.length) {
			await opts?.onStored?.()
			this.streamNotarizedPdfBytes(res, pdfBytes, row, streamOpts)
			return
		}

		throw new HttpException(
			{
				message: NOTARIZED_PDF_NOT_READY_MESSAGE,
				error: {
					code: "NOTARIZED_PDF_NOT_READY",
					message: NOTARIZED_PDF_NOT_READY_MESSAGE,
				},
			},
			425
		)
	}

	private isValidPdfBuffer(bytes: Buffer | null | undefined): bytes is Buffer {
		return Boolean(bytes?.length && bytes.subarray(0, 4).toString("ascii") === "%PDF")
	}

	private async clearInvalidStoredNotarizedPdf(projectId: string): Promise<void> {
		const now = new Date()
		await db
			.update(quicksignProjects)
			.set({ notarizedFileObjectId: null, updatedAt: now })
			.where(eq(quicksignProjects.id, projectId))
		this.log.debug(`Cleared interim notarized PDF reference project=${projectId}`)
	}

	/**
	 * Poll-friendly readiness probe: true when a stored copy or DocOnChain fetch has readable
	 * electronic notarial seal text (not merely "project completed" without seal bytes).
	 */
	async probeQuicksignNotarizedPdfReady(projectId: string): Promise<boolean> {
		const qsign = await this.readQsignStoredPackage(projectId)
		if (qsign.applies) return Boolean(qsign.bytes?.length)

		const row = await this.loadQuicksignPdfContext(projectId)
		if (!row) return false

		if (this.servesPreSignedOriginalPdf(row)) {
			const original = await this.readPreSignedOriginalPdfBytes(row.documentFileObjectId)
			return Boolean(original?.length)
		}

		const projectUuid = row.doconchainProjectUuid?.trim()
		if (!projectUuid) return false

		const requireReadableSeal = this.shouldRequireReadableSeal(row)

		if (row.notarizedFileObjectId) {
			const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
			if (this.isCompletedNotarizedPdfBytes(stored, { requireReadableSeal })) {
				this.notarizedProbeCache.delete(projectId)
				return true
			}
			if (
				row.status === "completed" &&
				this.isValidPdfBuffer(stored) &&
				!this.isUnusableStoredNotarizedPdf(stored)
			) {
				this.notarizedProbeCache.delete(projectId)
				return true
			}
			if (this.isUnusableStoredNotarizedPdf(stored)) {
				await this.clearInvalidStoredNotarizedPdf(projectId)
			}
		}

		if (usesDocusignForLiveSigning(row.signingMode)) {
			try {
				const status = await this.docusign.getEnvelopeStatus(projectUuid)
				const ready = status.status === "completed" || status.status === "signed"
				if (ready) {
					this.notarizedProbeCache.delete(projectId)
					return true
				}
			} catch {
				/* DocuSign probe failed */
			}
			this.notarizedProbeCache.set(projectId, {
				until: Date.now() + NOTARIZED_PROBE_COOLDOWN_MS,
				ready: false,
			})
			return false
		}

		return false
	}

	async isPreSignedQuicksignProject(quicksignProjectId: string): Promise<boolean> {
		const row = await this.loadQuicksignPdfContext(quicksignProjectId)
		return row ? this.isPreSignedProject(row) : false
	}

	private async listDoconchainTokenCandidates(enpEmail: string): Promise<string[]> {
		const emails = [enpEmail.trim()].filter(Boolean)
		const org = doconchainOrgEmailFallback()?.trim()
		if (org && !emails.some(e => e.toLowerCase() === org.toLowerCase())) {
			emails.push(org)
		}
		const tokens: string[] = []
		for (const email of emails) {
			try {
				tokens.push(await this.dc.getAccessToken(email, { allowOrgFallback: false }))
			} catch {
				/* try next email */
			}
		}
		return tokens
	}

	/** Sealed PDF from the DocOnChain vault, trying the ENP token then the org fallback token. */
	private async fetchFromDoconchainVault(
		enpEmail: string,
		row: { id: string; doconchainProjectUuid: string },
		opts?: { bypassDownloadGap?: boolean }
	): Promise<Buffer | null> {
		const projectUuid = row.doconchainProjectUuid.trim()
		const tokens = await this.listDoconchainTokenCandidates(enpEmail)
		if (!tokens.length) {
			this.log.warn(`[DC-WEBHOOK] no DocOnChain token (ENP or org) quicksign=${row.id}`)
			return null
		}
		for (const [i, token] of tokens.entries()) {
			const which = i === 0 ? "enp" : "org-fallback"
			try {
				const bytes = await this.dc.fetchNotarizedPdfBytes({
					token,
					projectUuid,
					trustPublished: true,
					bypassDownloadGap: opts?.bypassDownloadGap === true,
				})
				if (bytes?.length) {
					this.log.log(
						`[DC-WEBHOOK] vault PDF fetched quicksign=${row.id} project_uuid=${projectUuid} token=${which} bytes=${bytes.length}`
					)
					return bytes
				}
				this.log.log(
					`[DC-WEBHOOK] vault PDF not available yet quicksign=${row.id} project_uuid=${projectUuid} token=${which}`
				)
			} catch (error) {
				const msg = error instanceof Error ? error.message : String(error)
				this.log.warn(
					`[DC-WEBHOOK] vault fetch failed quicksign=${row.id} token=${which}: ${msg.slice(0, 180)}`
				)
			}
		}
		return null
	}

	private async fetchDocusignCombinedPdf(envelopeId: string): Promise<Buffer | null> {
		try {
			const fromDs = await this.docusign.downloadCombinedPdf(envelopeId)
			return this.isValidPdfBuffer(fromDs) ? fromDs : null
		} catch (error) {
			const msg = error instanceof Error ? error.message : String(error)
			this.log.warn(
				`Notarized PDF resolve skipped DocuSign envelope=${envelopeId}: ${msg.slice(0, 180)}`
			)
			return null
		}
	}

	/**
	 * One sealed-file save when View/Download has no stored copy yet.
	 * Uses the archive job's vault read (list, Get Specific, CDN). Does not call
	 * `/projects/{id}` or `/projects/{id}/download`. A second click waits on the job
	 * already running instead of starting another one.
	 */
	async ensureStoredNotarizedPdfBytes(quicksignProjectId: string): Promise<Buffer | null> {
		const stored = await this.readStoredNotarizedPdf(quicksignProjectId)
		if (stored?.length) return stored

		if (this.activeJobs.has(quicksignProjectId)) {
			return this.waitForStoredNotarizedPdf(quicksignProjectId, 40_000)
		}

		this.activeJobs.add(quicksignProjectId)
		try {
			const fileId = await this.archiveQuicksignProjectPdf(quicksignProjectId)
			if (!fileId) {
				this.archivePollCooldownUntil.set(quicksignProjectId, Date.now() + 60_000)
				return null
			}
			this.archivePollCooldownUntil.set(
				quicksignProjectId,
				Date.now() + ARCHIVE_DOWNLOAD_COOLDOWN_MS
			)
			this.notifyArchived(quicksignProjectId)
			return this.readStoredNotarizedPdf(quicksignProjectId)
		} finally {
			this.activeJobs.delete(quicksignProjectId)
		}
	}

	private async waitForStoredNotarizedPdf(
		quicksignProjectId: string,
		timeoutMs: number
	): Promise<Buffer | null> {
		const deadline = Date.now() + timeoutMs
		while (Date.now() < deadline) {
			const stored = await this.readStoredNotarizedPdf(quicksignProjectId)
			if (stored?.length) return stored
			if (!this.activeJobs.has(quicksignProjectId)) break
			await sleep(500)
		}
		return this.readStoredNotarizedPdf(quicksignProjectId)
	}

	/** Stored sealed copy only (never calls DocOnChain); null when nothing usable is archived yet. */
	async readStoredNotarizedPdf(quicksignProjectId: string): Promise<Buffer | null> {
		const qsign = await this.readQsignStoredPackage(quicksignProjectId)
		if (qsign.applies) return qsign.bytes

		const [row] = await db
			.select({
				status: quicksignProjects.status,
				signingMode: quicksignProjects.signingMode,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, quicksignProjectId))
			.limit(1)
		if (!row?.notarizedFileObjectId) return null
		const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
		if (
			this.isCompletedNotarizedPdfBytes(stored, {
				requireReadableSeal: this.shouldRequireReadableSeal(row),
			})
		) {
			return stored
		}
		if (
			row.status === "completed" &&
			this.isValidPdfBuffer(stored) &&
			!this.isUnusableStoredNotarizedPdf(stored)
		) {
			return stored
		}
		return null
	}

	/** Strict seal text only while DocOnChain may still be mid-seal; completed acts trust published bytes. */
	private shouldRequireReadableSeal(row: {
		signingMode?: string | null
		status?: string | null
	}): boolean {
		if (usesDocusignForLiveSigning(row.signingMode)) return false
		if (row.status === "completed") return false
		return true
	}

	/** Only clear archives that are clearly the wrong file (CoC / blank template / legacy footer). */
	private isUnusableStoredNotarizedPdf(bytes: Buffer | null | undefined): boolean {
		if (!this.isValidPdfBuffer(bytes)) return true
		if (pdfLooksLikeDoconchainCertificateOfCompletion(bytes)) return true
		if (pdfHasBlankNotarialTemplateLines(bytes)) return true
		if (pdfHasQlegalFooterWithoutDoconchainSeal(bytes)) return true
		return false
	}

	/**
	 * A qsign package is the bytes FEAT-008 stored. It is not a DocOnChain export,
	 * so the sealed-PDF heuristics and the vault are not used.
	 */
	/**
	 * The unencrypted PDF/A-2b copy built for the Supreme Court (`sc_pdfa_file_object_id`). Streamed
	 * byte for byte, never with a viewer password (it has none). 425 when the project has no SC copy.
	 * Opens land in the access history on the caller's channel.
	 */
	async streamQuicksignScPdf(
		quicksignProjectId: string,
		res: Response,
		opts: { download?: boolean; fileTitle?: string | null; accessChannel?: QsignDocumentAccessChannel }
	): Promise<void> {
		const [row] = await db
			.select({
				signingProvider: quicksignProjects.signingProvider,
				scPdfaFileObjectId: quicksignProjects.scPdfaFileObjectId,
				scPdfaStatus: quicksignProjects.scPdfaStatus,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, quicksignProjectId))
			.limit(1)
		const fileId = row?.signingProvider === "qsign" ? row.scPdfaFileObjectId?.trim() : null
		const bytes = fileId ? await this.files.readStoredFileBuffer(fileId).catch(() => null) : null
		if (!bytes || !this.isValidPdfBuffer(bytes)) {
			const message =
				row?.scPdfaStatus === "failed"
					? "The Supreme Court copy could not be built when this document was sealed."
					: "This document has no Supreme Court copy."
			throw new HttpException(
				{ message, error: { code: "SC_PDFA_COPY_NOT_AVAILABLE", message } },
				425
			)
		}
		const title = (opts.fileTitle ?? "").replace(/\.pdf$/i, "").replace(/[^\w.-]+/g, "-").slice(0, 80)
		this.dc.streamPdfBufferToExpressResponse(res, bytes, {
			asAttachment: opts.download === true,
			filename: `${title || "notarized-document"}-SC-PDFA.pdf`,
		})
		void recordQsignDocumentOpenForProject({
			projectId: quicksignProjectId,
			event: opts.download === true ? "downloaded" : "opened",
			channel: opts.accessChannel ?? "enb",
			req: res.req,
		})
	}

	private async readQsignStoredPackage(
		projectId: string
	): Promise<{ applies: boolean; bytes: Buffer | null; password: string | null }> {
		const [row] = await db
			.select({
				signingProvider: quicksignProjects.signingProvider,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (row?.signingProvider !== "qsign") return { applies: false, bytes: null, password: null }
		if (!row.notarizedFileObjectId) return { applies: true, bytes: null, password: null }
		const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
		const bytes = this.isValidPdfBuffer(stored) ? stored : null
		// Packages sealed with QSIGN_ENCRYPT_NOTARIZED_PDF open with the document password.
		// The bytes are never rewritten; in-app viewers and bundles get the password instead.
		const password =
			bytes && pdfBufferLooksEncrypted(bytes) ? await this.qsignOpenPassword(projectId) : null
		return { applies: true, bytes, password }
	}

	/** The qsign open password from the access row (decrypted server-side), or null. */
	private async qsignOpenPassword(projectId: string): Promise<string | null> {
		try {
			const access = await findQsignDocumentAccessForProject(projectId)
			return revealQsignDocumentPassword(access?.passwordCiphertext)
		} catch (error) {
			const msg = error instanceof Error ? error.message : String(error)
			this.log.warn(`qsign open password lookup failed project=${projectId}: ${msg.slice(0, 160)}`)
			return null
		}
	}

	/** DocOnChain `Document Completed` — not audit certificate or sign-only interim copy. */
	private isCompletedNotarizedPdfBytes(
		bytes: Buffer | null | undefined,
		opts?: { requireReadableSeal?: boolean }
	): bytes is Buffer {
		if (!this.isValidPdfBuffer(bytes)) return false
		if (pdfLooksLikeDoconchainCertificateOfCompletion(bytes)) return false
		if (pdfHasBlankNotarialTemplateLines(bytes)) return false
		if (pdfHasQlegalFooterWithoutDoconchainSeal(bytes)) return false
		// Readable seal block, or /Encrypt (DocOnChain document_password). Never page count alone —
		// multi-page sign-only interim PDFs have signatures but no seal/certificate/password.
		if (pdfHasDoconchainSealedExportEvidence(bytes)) return true
		if (opts?.requireReadableSeal) return false
		// DocuSign / completed-project path: allow trusted published source without latin1 seal text.
		return isAcceptableSealedNotarizedPdf(bytes, true)
	}
}

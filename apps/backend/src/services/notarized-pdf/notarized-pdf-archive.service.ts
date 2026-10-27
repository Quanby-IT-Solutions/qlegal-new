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

/** One vault download per run. DocOnChain stores a new PDF on every download GET. */
const ARCHIVE_RETRY_DELAYS_MS = [0]
/**
 * DocOnChain sends `project.completed` once when the sealed PDF is already in the vault.
 * One fetch on that webhook — no DocOnChain retries, and we do not poll waiting for View.
 */
const WEBHOOK_ARCHIVE_RETRY_DELAYS_MS = [0] as const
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
	/**
	 * Completed-webhook archive requested while another job was already running.
	 * Re-run with vault retries after the current job finishes if still unstored.
	 */
	private readonly pendingWebhookFetch = new Set<string>()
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
	 *
	 * Prefer `webhookFetch` on `project.completed` — DocOnChain says the vault item is ready then,
	 * so we must not wait for the user to open View/Download.
	 */
	scheduleArchiveToS3(
		projectId: string,
		opts?: {
			force?: boolean
			/** project.completed: download even if an earlier attempt already used the vault gap. */
			webhookFetch?: boolean
			onArchived?: () => void | Promise<void>
		}
	): void {
		if (opts?.onArchived) {
			const listeners = this.archivedListeners.get(projectId) ?? []
			listeners.push(opts.onArchived)
			this.archivedListeners.set(projectId, listeners)
		}
		if (opts?.webhookFetch) {
			this.archivePollCooldownUntil.delete(projectId)
			this.pendingWebhookFetch.add(projectId)
		}
		if (this.activeJobs.has(projectId)) {
			if (opts?.webhookFetch) {
				this.log.log(
					`[DC-WEBHOOK] archive already running; queued completed-webhook re-fetch quicksign=${projectId}`
				)
			}
			return
		}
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
			void this.drainPendingWebhookFetch(projectId)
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
		const fromWebhook = opts?.webhookFetch === true || this.pendingWebhookFetch.has(projectId)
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
				this.pendingWebhookFetch.delete(projectId)
				this.activeJobs.delete(projectId)
				this.notifyArchived(projectId)
				return
			}
		}

		this.log.log(
			`[DC-WEBHOOK] archive job start quicksign=${projectId} project_uuid=${existing?.doconchainProjectUuid ?? "-"} force=${opts?.force === true} webhookFetch=${fromWebhook}`
		)
		void this.runArchiveJob(projectId, fromWebhook).catch(e => {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Notarized PDF S3 archive failed project=${projectId}: ${msg.slice(0, 280)}`)
		})
	}

	private async runArchiveJob(projectId: string, fromWebhook = false): Promise<void> {
		try {
			if (fromWebhook) this.pendingWebhookFetch.delete(projectId)
			// Completed webhook: one vault fetch. DocOnChain already finished processing.
			const delays = fromWebhook ? WEBHOOK_ARCHIVE_RETRY_DELAYS_MS : ARCHIVE_RETRY_DELAYS_MS
			for (const [i, delay] of delays.entries()) {
				if (delay > 0) await sleep(delay)
				this.log.log(
					`[DC-WEBHOOK] archive fetch ${i + 1}/${delays.length} quicksign=${projectId} webhookFetch=${fromWebhook}`
				)
				const fileId = await this.archiveQuicksignProjectPdf(projectId, undefined, {
					bypassDownloadGap: fromWebhook,
				})
				if (fileId) {
					this.archivePollCooldownUntil.set(projectId, Date.now() + ARCHIVE_DOWNLOAD_COOLDOWN_MS)
					this.pendingWebhookFetch.delete(projectId)
					this.log.log(
						`[DC-WEBHOOK] notarized PDF stored without View quicksign=${projectId} file=${fileId}`
					)
					this.notifyArchived(projectId)
					return
				}
			}
			this.archivePollCooldownUntil.set(projectId, Date.now() + 60_000)
			this.log.warn(
				`[DC-WEBHOOK] vault fetch after completed/validated webhook failed quicksign=${projectId} (no View fallback)`
			)
			if (!fromWebhook) this.archivedListeners.delete(projectId)
		} finally {
			this.activeJobs.delete(projectId)
			void this.drainPendingWebhookFetch(projectId)
		}
	}

	/** If a completed webhook arrived during another archive job, start the vault fetch now. */
	private async drainPendingWebhookFetch(projectId: string): Promise<void> {
		if (!this.pendingWebhookFetch.has(projectId) || this.activeJobs.has(projectId)) return
		const stored = await this.readStoredNotarizedPdfBytes(projectId)
		if (stored?.length) {
			this.pendingWebhookFetch.delete(projectId)
			this.notifyArchived(projectId)
			return
		}
		this.log.log(
			`[DC-WEBHOOK] starting queued completed-webhook vault fetch quicksign=${projectId}`
		)
		this.scheduleArchiveToS3(projectId, { force: true, webhookFetch: true })
	}

	/**
	 * Copy sealed PDF bytes into `file_objects` / S3 and link on `quicksign_projects.notarized_file_object_id`.
	 * Returns the file object id when stored (existing or new).
	 */
	/** Stored sealed copy only. Does not call DocOnChain. */
	async readStoredNotarizedPdfBytes(projectId: string): Promise<Buffer | null> {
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
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)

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
					this.archivePollCooldownUntil.set(
						projectId,
						Date.now() + ARCHIVE_DOWNLOAD_COOLDOWN_MS
					)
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

			// DocOnChain sealed PDFs are fetched once from the completed/validated webhook only.
			if (usesDocusignForLiveSigning(row.signingMode)) {
				const fromDs = await this.fetchDocusignCombinedPdf(projectUuid)
				if (fromDs) return fromDs
			}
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

		const notarizedPdf = await this.awaitResolvedNotarizedPdfBytes(quicksignProjectId, {
			beforeAttempt: opts?.beforeResolveAttempt,
			storedOnly: !usesDocusignForLiveSigning(row.signingMode),
		})
		if (!notarizedPdf?.length) {
			throw new HttpException(
				{
					message:
						"The sealed notarized PDF is not stored yet. It is fetched once when DocOnChain sends project.completed / validated.",
					error: {
						code: "NOTARIZED_PDF_NOT_READY",
						message:
							"The sealed notarized PDF is not stored yet. It is fetched once when DocOnChain sends project.completed / validated.",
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

		const doconchainStoredOnly = !usesDocusignForLiveSigning(row.signingMode)
		const pdfBytes =
			opts?.quickResolve || opts?.registryResolve
				? await this.ensureStoredNotarizedPdfBytes(quicksignProjectId)
				: await this.awaitResolvedNotarizedPdfBytes(quicksignProjectId, {
						beforeAttempt: opts?.beforeResolveAttempt,
						retryDelaysMs,
						storedOnly: doconchainStoredOnly,
					})

		if (pdfBytes?.length) {
			await opts?.onStored?.()
			this.streamNotarizedPdfBytes(res, pdfBytes, row, streamOpts)
			return
		}

		throw new HttpException(
			{
				message:
					"The sealed notarized PDF is not stored yet. It is fetched once when DocOnChain sends project.completed / validated.",
				error: {
					code: "NOTARIZED_PDF_NOT_READY",
					message:
						"The sealed notarized PDF is not stored yet. It is fetched once when DocOnChain sends project.completed / validated.",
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
	 * Serve the sealed PDF already archived from the DocOnChain completed/validated webhook.
	 * View/Download must not call the DocOnChain vault — that fetch happens once on the webhook.
	 * DocuSign envelopes still resolve on demand when nothing is stored yet.
	 */
	async ensureStoredNotarizedPdfBytes(quicksignProjectId: string): Promise<Buffer | null> {
		const stored = await this.readStoredNotarizedPdf(quicksignProjectId)
		if (stored?.length) return stored

		if (this.activeJobs.has(quicksignProjectId)) {
			return this.waitForStoredNotarizedPdf(quicksignProjectId, 40_000)
		}

		const row = await this.loadQuicksignPdfContext(quicksignProjectId)
		if (!row?.doconchainProjectUuid?.trim()) return null
		if (!usesDocusignForLiveSigning(row.signingMode)) {
			return null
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

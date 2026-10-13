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

import { AdobeSignService } from "@/services/adobe-sign/adobe-sign.service"
import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { DocusignEsignService } from "@/services/docusign/docusign-esign.service"
import { db } from "@/common/database/database.client"
import {
	doconchainOrgEmailFallback,
	usesAdobeSignForLiveSigning,
	usesDocusignForLiveSigning,
} from "@/config/env.config"
import { FilesService } from "@/modules/v1/files/files.service"
import { ensureReviewFileQuicksignLink } from "@/modules/v1/quicksign/lib/ensure-review-quicksign-link"
import {
	presignedRequiresEnpDoconchainSigning,
	resolveQuicksignSigningModeFromReview,
} from "@/modules/v1/quicksign/lib/resolve-quicksign-signing-mode"
import {
	encryptPasswordProtectedPdf,
	isPdfOpenableWithPassword,
	pdfBufferLooksEncrypted,
} from "@/utils/decrypt-doconchain-pdf"
import {
	isAcceptableSealedNotarizedPdf,
	pdfHasBlankNotarialTemplateLines,
	pdfHasDoconchainSealedExportEvidence,
	pdfHasQlegalFooterWithoutDoconchainSeal,
	pdfLooksLikeDoconchainCertificateOfCompletion,
} from "@/utils/doconchain-sealed-pdf-heuristic"

import { IntegratedNotarizedBundleService } from "./integrated-notarized-bundle.service"

const ARCHIVE_RETRY_DELAYS_MS = [0, 3_000, 8_000, 20_000, 45_000, 90_000, 120_000, 180_000]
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
		private readonly adobeSign: AdobeSignService,
		private readonly integratedBundle: IntegratedNotarizedBundleService
	) {}

	/** DocuSign/Adobe Sign combined-document downloads carry no DocOnChain notarial seal to scan for. */
	private usesVendorEsignForLiveSigning(signingMode?: string | null): boolean {
		return usesDocusignForLiveSigning(signingMode) || usesAdobeSignForLiveSigning(signingMode)
	}

	/**
	 * True when a stored Adobe/DocuSign notarized PDF should have been
	 * password-protected (a `documentPassword` is set on the project) but the cached
	 * bytes don't actually open with that password — e.g. archived before
	 * `applyDocumentPasswordIfNeeded` existed, from a run where the encryptor failed
	 * and silently fell back to the plain bytes, or (confirmed live) Adobe's own
	 * `combinedDocument` already carries a REAL `/Encrypt` dictionary of its own — a
	 * post-signature empty-password edit-lock, unrelated to our password — which used
	 * to make a plain "does `/Encrypt` appear anywhere" check wrongly conclude the
	 * password was already applied. Verifying the password actually opens the file
	 * (see {@link isPdfOpenableWithPassword}) catches both cases. Callers use this to
	 * invalidate the cache and re-fetch + re-encrypt instead of serving a copy that
	 * opens without our password forever.
	 */
	private async isMissingExpectedPasswordProtection(
		row: { signingMode?: string | null; documentPassword?: string | null },
		storedBytes: Buffer
	): Promise<boolean> {
		if (!this.usesVendorEsignForLiveSigning(row.signingMode)) return false
		const password = row.documentPassword?.trim()
		if (!password) return false
		// A plain unencrypted stale copy has no /Encrypt at all — definitely missing.
		// (createReader ignores the password option entirely for an unencrypted file
		// and opens it fine either way, so that check alone can't tell this case apart
		// from a properly-protected one — confirmed live — hence checking both.)
		if (!pdfBufferLooksEncrypted(storedBytes)) return true
		return !(await isPdfOpenableWithPassword(storedBytes, password))
	}

	/**
	 * Background job: fetch from DocOnChain vault and copy into our object storage (idempotent).
	 * `onArchived` runs once a readable sealed copy is stored (immediately when one already is).
	 */
	scheduleArchiveToS3(
		projectId: string,
		opts?: { force?: boolean; onArchived?: () => void | Promise<void> }
	): void {
		if (opts?.onArchived) {
			const listeners = this.archivedListeners.get(projectId) ?? []
			listeners.push(opts.onArchived)
			this.archivedListeners.set(projectId, listeners)
		}
		void this.maybeScheduleArchive(projectId, opts).catch(e => {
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

	private async maybeScheduleArchive(projectId: string, opts?: { force?: boolean }): Promise<void> {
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
				this.notifyArchived(projectId)
				return
			}
			await this.clearInvalidStoredNotarizedPdf(projectId)
		}

		if (!opts?.force) {
			const cooldownUntil = this.archivePollCooldownUntil.get(projectId) ?? 0
			if (Date.now() < cooldownUntil) return
		}

		if (this.activeJobs.has(projectId)) return
		void this.runArchiveJob(projectId).catch(e => {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Notarized PDF S3 archive failed project=${projectId}: ${msg.slice(0, 280)}`)
		})
	}

	private async runArchiveJob(projectId: string): Promise<void> {
		if (this.activeJobs.has(projectId)) return
		this.activeJobs.add(projectId)
		try {
			for (const delay of ARCHIVE_RETRY_DELAYS_MS) {
				if (delay > 0) await sleep(delay)
				const fileId = await this.archiveQuicksignProjectPdf(projectId)
				if (fileId) {
					this.log.log(`Notarized PDF archived to S3 project=${projectId} file=${fileId}`)
					this.archivePollCooldownUntil.delete(projectId)
					this.notifyArchived(projectId)
					return
				}
			}
			this.log.warn(`Notarized PDF S3 archive gave up after retries (project ${projectId})`)
			this.archivePollCooldownUntil.set(projectId, Date.now() + 90_000)
			this.archivedListeners.delete(projectId)
		} finally {
			this.activeJobs.delete(projectId)
		}
	}

	/**
	 * Copy sealed PDF bytes into `file_objects` / S3 and link on `quicksign_projects.notarized_file_object_id`.
	 * Returns the file object id when stored (existing or new).
	 */
	async archiveQuicksignProjectPdf(projectId: string, pdf?: Buffer): Promise<string | null> {
		const [row] = await db
			.select({
				id: quicksignProjects.id,
				enpUserId: quicksignProjects.enpUserId,
				title: quicksignProjects.title,
				status: quicksignProjects.status,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				signingMode: quicksignProjects.signingMode,
				documentPassword: quicksignProjects.documentPassword,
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
				this.isCompletedNotarizedPdfBytes(stored, { requireReadableSeal }) &&
				!(await this.isMissingExpectedPasswordProtection(row, stored))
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

		if (!enp?.subOrgId || !enp.email) return null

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
			} else if (usesAdobeSignForLiveSigning(row.signingMode)) {
				try {
					bytes = await this.adobeSign.downloadCombinedDocument({
						agreementId: row.doconchainProjectUuid.trim(),
						actingUserEmail: enp.email,
					})
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.debug(
						`Notarized PDF archive Adobe Sign fetch skipped project=${projectId}: ${msg.slice(0, 160)}`
					)
					return null
				}
			} else {
				try {
					const token = await this.dc.getAccessToken(enp.email, { allowOrgFallback: false })
					bytes =
						(await this.dc.fetchNotarizedPdfBytes({
							token,
							projectUuid: row.doconchainProjectUuid.trim(),
							tryVault: true,
							trustPublished,
						})) ?? undefined
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.debug(
						`Notarized PDF archive fetch skipped project=${projectId}: ${msg.slice(0, 160)}`
					)
					return null
				}
			}
		}
		if (!bytes?.length) return null
		if (this.usesVendorEsignForLiveSigning(row.signingMode)) {
			if (!this.isValidPdfBuffer(bytes)) return null
			// Adobe Sign / DocuSign don't encrypt their output — DocOnChain does, server-side.
			bytes = await this.applyDocumentPasswordIfNeeded(bytes, row.documentPassword, projectId)
		} else if (this.isUnusableStoredNotarizedPdf(bytes)) {
			return null
		} else if (
			!pdfHasDoconchainSealedExportEvidence(bytes) &&
			!(trustPublished && isAcceptableSealedNotarizedPdf(bytes, true))
		) {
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

	/** Adobe Sign's x-api-user header — every call for one agreement must act as the notarizing ENP. */
	private async resolveEnpEmail(enpUserId: string): Promise<string | null> {
		const [row] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, enpUserId))
			.limit(1)
		return row?.email?.trim() || null
	}

	/**
	 * DocOnChain encrypts its own sealed PDFs with `document_password` server-side; Adobe
	 * Sign and DocuSign don't (confirmed live against Adobe's API), so the same password
	 * shown to users would otherwise do nothing on those two providers' output. Applies it
	 * here instead. No-op if the PDF already looks encrypted or no password is set.
	 */
	private async applyDocumentPasswordIfNeeded(
		pdf: Buffer,
		documentPassword: string | null | undefined,
		projectUuid: string
	): Promise<Buffer> {
		const password = documentPassword?.trim()
		if (!password) return pdf
		try {
			return await encryptPasswordProtectedPdf(pdf, password)
		} catch (error) {
			const msg = error instanceof Error ? error.message : String(error)
			this.log.warn(`Could not password-protect notarized PDF project=${projectUuid}: ${msg.slice(0, 180)}`)
			return pdf
		}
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
					reviewLink.reviewSigningMode,
					reviewLink.notarizationType ?? "acknowledgment"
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
					if (
						this.isCompletedNotarizedPdfBytes(stored, { requireReadableSeal }) &&
						!(await this.isMissingExpectedPasswordProtection(row, stored))
					) {
						return stored
					}
					// Keep archived bytes for completed acts even when seal text is compressed —
					// clearing them causes notarial-book View to hang retrying DocOnChain forever.
					if (
						trustPublished &&
						this.isValidPdfBuffer(stored) &&
						!this.isUnusableStoredNotarizedPdf(stored) &&
						!(await this.isMissingExpectedPasswordProtection(row, stored))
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

			const fromDc = await this.resolveNotarizedPdfBytes(row, projectUuid, {
				requireReadableSeal,
				trustPublished,
			})
			if (fromDc?.length) return fromDc

			try {
				const archivedId = await this.archiveQuicksignProjectPdf(quicksignProjectId)
				if (archivedId) {
					const stored = await this.files.readStoredFileBuffer(archivedId)
					if (this.isCompletedNotarizedPdfBytes(stored, { requireReadableSeal })) return stored
					if (
						trustPublished &&
						this.isValidPdfBuffer(stored) &&
						!this.isUnusableStoredNotarizedPdf(stored)
					) {
						return stored
					}
				}
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.debug(
					`Notarized PDF archive during view skipped project=${quicksignProjectId}: ${msg.slice(0, 160)}`
				)
			}
		}

		return null
	}

	/**
	 * Fetch sealed notarized PDF bytes from DocOnChain only (skips S3 `notarized_file_object_id` cache).
	 * Used for registry Download so users receive a vault copy suitable for DOC Verify.
	 */
	private async fetchSealedNotarizedPdfFromDoconchain(
		quicksignProjectId: string,
		opts?: {
			beforeAttempt?: () => Promise<void>
			retryDelaysMs?: readonly number[]
		}
	): Promise<Buffer | null> {
		const delays = opts?.retryDelaysMs ?? VIEW_RESOLVE_RETRY_DELAYS_MS
		for (const delay of delays) {
			if (delay > 0) await sleep(delay)
			await opts?.beforeAttempt?.()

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

			const fromDc = await this.resolveNotarizedPdfBytes(row, projectUuid, {
				skipStoredCopy: true,
				requireReadableSeal,
				trustPublished,
			})
			if (fromDc?.length) return fromDc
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
		})
		if (!notarizedPdf?.length) {
			throw new HttpException(
				{
					message:
						"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try View again.",
					error: {
						code: "NOTARIZED_PDF_NOT_READY",
						message:
							"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try View again.",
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
			/** Skip S3 cache and stream the sealed PDF fetched from DocOnChain (registry Download). */
			fetchFromDoconchain?: boolean
			/** Shorter resolve loop for notarial-book View/Download. */
			registryResolve?: boolean
			/**
			 * Client-polled View (meeting / QuickSign): serve only the stored copy and 425 otherwise.
			 * DocOnChain is reached by the webhook and the single per-project archive job, not per poll.
			 */
			quickResolve?: boolean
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

		if (opts?.fetchFromDoconchain) {
			const fromDc = await this.fetchSealedNotarizedPdfFromDoconchain(quicksignProjectId, {
				beforeAttempt: opts.beforeResolveAttempt,
				retryDelaysMs,
			})
			if (fromDc?.length) {
				// Do not stamp ENB footer on DocOnChain download — keeps the vaulted signature intact for DOC Verify.
				this.streamNotarizedPdfBytes(res, fromDc, row, streamOpts)
				void this.archiveQuicksignProjectPdf(row.id, fromDc)
				return
			}

			throw new HttpException(
				{
					message:
						"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try Download again.",
					error: {
						code: "NOTARIZED_PDF_NOT_READY",
						message:
							"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try Download again.",
					},
				},
				425
			)
		}

		const pdfBytes = await this.awaitResolvedNotarizedPdfBytes(
			quicksignProjectId,
			opts?.quickResolve
				? { retryDelaysMs: [0], storedOnly: true }
				: { beforeAttempt: opts?.beforeResolveAttempt, retryDelaysMs }
		)

		if (pdfBytes?.length) {
			this.streamNotarizedPdfBytes(res, pdfBytes, row, streamOpts)
			if (!opts?.quickResolve) void this.archiveQuicksignProjectPdf(row.id, pdfBytes)
			return
		}

		if (opts?.quickResolve) this.scheduleArchiveToS3(row.id)

		throw new HttpException(
			{
				message:
					"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try View again.",
				error: {
					code: "NOTARIZED_PDF_NOT_READY",
					message:
						"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try View again.",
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

		if (usesAdobeSignForLiveSigning(row.signingMode)) {
			try {
				const actingUserEmail = await this.resolveEnpEmail(row.enpUserId)
				if (!actingUserEmail) throw new Error("ENP email not found for Adobe Sign status probe")
				const status = await this.adobeSign.getAgreementStatus({
					agreementId: projectUuid,
					actingUserEmail,
				})
				if (status.status === "signed" || status.status === "completed") {
					this.notarizedProbeCache.delete(projectId)
					return true
				}
			} catch {
				/* Adobe Sign probe failed */
			}
			this.notarizedProbeCache.set(projectId, {
				until: Date.now() + NOTARIZED_PROBE_COOLDOWN_MS,
				ready: false,
			})
			return false
		}

		const probeCached = this.notarizedProbeCache.get(projectId)
		if (probeCached && Date.now() < probeCached.until) {
			return probeCached.ready
		}

		let ready = false
		const [enp] = await db
			.select({ email: users.email })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, row.enpUserId))
			.limit(1)
		if (enp?.email?.trim()) {
			const tokens = await this.listDoconchainTokenCandidates(enp.email)
			for (const token of tokens) {
				if (await this.dc.isVaultNotarizedFilePublished({ token, projectUuid })) {
					ready = true
					break
				}
			}
		}

		if (ready) {
			this.notarizedProbeCache.delete(projectId)
		} else {
			this.notarizedProbeCache.set(projectId, {
				until: Date.now() + NOTARIZED_PROBE_COOLDOWN_MS,
				ready: false,
			})
		}
		return ready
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

	private async resolveNotarizedPdfBytes(
		row: {
			id: string
			enpUserId: string
			notarizedFileObjectId: string | null
			signingMode?: string | null
			documentPassword?: string | null
			status?: string | null
		},
		projectUuid: string,
		opts?: {
			skipStoredCopy?: boolean
			requireReadableSeal?: boolean
			trustPublished?: boolean
		}
	): Promise<Buffer | null> {
		const sealOpts = { requireReadableSeal: opts?.requireReadableSeal }
		const trustPublished = opts?.trustPublished === true || row.status === "completed"

		if (!opts?.skipStoredCopy && row.notarizedFileObjectId) {
			try {
				const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
				if (
					this.isCompletedNotarizedPdfBytes(stored, sealOpts) &&
					!(await this.isMissingExpectedPasswordProtection(row, stored))
				) {
					return stored
				}
				if (
					trustPublished &&
					this.isValidPdfBuffer(stored) &&
					!this.isUnusableStoredNotarizedPdf(stored) &&
					!(await this.isMissingExpectedPasswordProtection(row, stored))
				) {
					return stored
				}
				if (this.isUnusableStoredNotarizedPdf(stored)) {
					await this.clearInvalidStoredNotarizedPdf(row.id)
				}
			} catch {
				await this.clearInvalidStoredNotarizedPdf(row.id).catch(() => undefined)
			}
		}

		if (!opts?.skipStoredCopy) {
			this.scheduleArchiveToS3(row.id, { force: true })
		}

		if (usesDocusignForLiveSigning(row.signingMode)) {
			try {
				const fromDs = await this.docusign.downloadCombinedPdf(projectUuid)
				if (this.isValidPdfBuffer(fromDs)) {
					return await this.applyDocumentPasswordIfNeeded(fromDs, row.documentPassword, projectUuid)
				}
			} catch (error) {
				const msg = error instanceof Error ? error.message : String(error)
				this.log.warn(
					`Notarized PDF resolve skipped DocuSign envelope=${projectUuid}: ${msg.slice(0, 180)}`
				)
			}
			return null
		}

		if (usesAdobeSignForLiveSigning(row.signingMode)) {
			try {
				const actingUserEmail = await this.resolveEnpEmail(row.enpUserId)
				if (!actingUserEmail) throw new Error("ENP email not found for Adobe Sign document download")
				const fromAdobe = await this.adobeSign.downloadCombinedDocument({
					agreementId: projectUuid,
					actingUserEmail,
				})
				if (this.isValidPdfBuffer(fromAdobe)) {
					return await this.applyDocumentPasswordIfNeeded(fromAdobe, row.documentPassword, projectUuid)
				}
			} catch (error) {
				const msg = error instanceof Error ? error.message : String(error)
				this.log.warn(
					`Notarized PDF resolve skipped Adobe Sign agreement=${projectUuid}: ${msg.slice(0, 180)}`
				)
			}
			return null
		}

		const [enp] = await db
			.select({ email: users.email })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, row.enpUserId))
			.limit(1)
		if (!enp?.email?.trim()) return null

		const tokens = await this.listDoconchainTokenCandidates(enp.email)
		if (!tokens.length) {
			this.log.warn("Notarized PDF resolve: no DocOnChain token (ENP or org email)")
			return null
		}

		for (const token of tokens) {
			try {
				const fromDc = await this.dc.fetchNotarizedPdfBytes({
					token,
					projectUuid,
					tryVault: true,
					forceVaultScan: true,
					trustPublished,
				})
				if (this.isCompletedNotarizedPdfBytes(fromDc, sealOpts)) return fromDc
				if (
					trustPublished &&
					this.isValidPdfBuffer(fromDc) &&
					!this.isUnusableStoredNotarizedPdf(fromDc)
				) {
					return fromDc
				}
			} catch (error) {
				const msg = error instanceof Error ? error.message : String(error)
				this.log.warn(
					`Notarized PDF resolve skipped DocOnChain token project=${projectUuid}: ${msg.slice(0, 180)}`
				)
			}
		}

		return null
	}

	/** Strict seal text only while DocOnChain may still be mid-seal; completed acts trust published bytes. */
	private shouldRequireReadableSeal(row: {
		signingMode?: string | null
		status?: string | null
	}): boolean {
		if (this.usesVendorEsignForLiveSigning(row.signingMode)) return false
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

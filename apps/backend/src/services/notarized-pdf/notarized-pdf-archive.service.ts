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
import { isDocusignEnvelopeIdShape } from "@/services/docusign/lib/docusign-envelope-id"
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
	looksLikePdfStrictlyMissingDoconchainNotarialSeal,
	pdfHasBlankNotarialTemplateLines,
	pdfHasDoconchainSealedExportEvidence,
	pdfHasQlegalFooterWithoutDoconchainSeal,
	pdfLooksLikeDoconchainCertificateOfCompletion,
} from "@/utils/doconchain-sealed-pdf-heuristic"

import { IntegratedNotarizedBundleService } from "./integrated-notarized-bundle.service"

export const ARCHIVE_RETRY_DELAYS_MS = [0, 3_000, 8_000, 20_000, 45_000, 90_000, 120_000, 180_000]
/**
 * View/Download — the wait a *person* is sitting through, which is not the wait a background
 * job can afford.
 *
 * **Patience belongs in the archive job, not inside a request.** At six entries this slept
 * 166s before answering, on top of a 9-page vault scan per token candidate — and the browser
 * then repeated the whole thing up to three times, because neither side knows the other is
 * retrying. The ENP saw a button that span for minutes and then said "not published yet", a
 * sentence that would have been just as true, and far more useful, after ten seconds.
 *
 * Three entries is 11s: long enough to catch a seal that lands moments after signing, short
 * enough that "not yet" arrives while the user is still looking at it. `runArchiveJob` keeps
 * the full ladder out to three minutes, where waiting costs nobody anything.
 */
export const VIEW_RESOLVE_RETRY_DELAYS_MS = ARCHIVE_RETRY_DELAYS_MS.slice(0, 3)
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

	constructor(
		private readonly files: FilesService,
		private readonly dc: DoconchainAdapterService,
		private readonly docusign: DocusignEsignService,
		private readonly integratedBundle: IntegratedNotarizedBundleService
	) {}

	/** Background job: fetch from DocOnChain vault and copy into our object storage (idempotent). */
	scheduleArchiveToS3(projectId: string, opts?: { force?: boolean }): void {
		void this.maybeScheduleArchive(projectId, opts)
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
			if (
				this.isValidPdfBuffer(stored) &&
				this.isCompletedNotarizedPdfBytes(stored, { requireReadableSeal: true })
			) {
				return
			} else {
				await this.clearInvalidStoredNotarizedPdf(projectId)
			}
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
					return
				}
			}
			this.log.warn(`Notarized PDF S3 archive gave up after retries (project ${projectId})`)
			this.archivePollCooldownUntil.set(projectId, Date.now() + 90_000)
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
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				signingMode: quicksignProjects.signingMode,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)

		if (!row?.doconchainProjectUuid?.trim()) return null
		if (row.notarizedFileObjectId) {
			const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
			if (
				this.isValidPdfBuffer(stored) &&
				this.isCompletedNotarizedPdfBytes(stored, {
					requireReadableSeal: !usesDocusignForLiveSigning(row.signingMode),
				})
			) {
				return row.notarizedFileObjectId
			}
			await this.clearInvalidStoredNotarizedPdf(projectId)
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
			if (this.readsFromDocusign(row.signingMode, row.doconchainProjectUuid)) {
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
				try {
					const token = await this.dc.getAccessToken(enp.email, { allowOrgFallback: false })
					bytes =
						(await this.dc.fetchNotarizedPdfBytes({
							token,
							projectUuid: row.doconchainProjectUuid.trim(),
							tryVault: true,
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
		// Judged by the vendor the bytes actually came from: a DocOnChain document fetched above
		// must clear DocOnChain's seal rules, not DocuSign's bare validity check.
		if (this.readsFromDocusign(row.signingMode, row.doconchainProjectUuid)) {
			if (!this.isValidPdfBuffer(bytes)) return null
		} else if (
			pdfLooksLikeDoconchainCertificateOfCompletion(bytes) ||
			looksLikePdfStrictlyMissingDoconchainNotarialSeal(bytes) ||
			pdfHasQlegalFooterWithoutDoconchainSeal(bytes) ||
			!pdfHasDoconchainSealedExportEvidence(bytes)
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

	private async loadQuicksignPdfContext(quicksignProjectId: string) {
		await ensureReviewFileQuicksignLink(quicksignProjectId)

		const [row] = await db
			.select({
				id: quicksignProjects.id,
				enpUserId: quicksignProjects.enpUserId,
				title: quicksignProjects.title,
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
		opts?: { beforeAttempt?: () => Promise<void> }
	): Promise<Buffer | null> {
		for (const delay of VIEW_RESOLVE_RETRY_DELAYS_MS) {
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

			const requireReadableSeal =
				!this.servesPreSignedOriginalPdf(row) && !usesDocusignForLiveSigning(row.signingMode)

			if (row.notarizedFileObjectId) {
				try {
					const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
					if (this.isCompletedNotarizedPdfBytes(stored, { requireReadableSeal })) return stored
					if (this.isValidPdfBuffer(stored)) {
						await this.clearInvalidStoredNotarizedPdf(quicksignProjectId)
					}
				} catch {
					await this.clearInvalidStoredNotarizedPdf(quicksignProjectId).catch(() => undefined)
				}
			}

			const fromDc = await this.resolveNotarizedPdfBytes(row, projectUuid, {
				requireReadableSeal,
			})
			if (fromDc?.length) return fromDc

			try {
				const archivedId = await this.archiveQuicksignProjectPdf(quicksignProjectId)
				if (archivedId) {
					const stored = await this.files.readStoredFileBuffer(archivedId)
					if (this.isCompletedNotarizedPdfBytes(stored, { requireReadableSeal })) return stored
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
		opts?: { beforeAttempt?: () => Promise<void> }
	): Promise<Buffer | null> {
		for (const delay of VIEW_RESOLVE_RETRY_DELAYS_MS) {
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

			const requireReadableSeal =
				!this.servesPreSignedOriginalPdf(row) && !usesDocusignForLiveSigning(row.signingMode)

			const fromDc = await this.resolveNotarizedPdfBytes(row, projectUuid, {
				skipStoredCopy: true,
				requireReadableSeal,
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

		const pdfBytes = await this.awaitResolvedNotarizedPdfBytes(quicksignProjectId, {
			beforeAttempt: opts?.beforeResolveAttempt,
		})

		if (pdfBytes?.length) {
			this.streamNotarizedPdfBytes(res, pdfBytes, row, streamOpts)
			void this.archiveQuicksignProjectPdf(row.id, pdfBytes)
			return
		}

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

	/**
	 * Whether DocuSign is the vendor to ask about this document.
	 *
	 * **Both halves, never the env var alone.** `DOCUMENT_SIGNING_PROVIDER` is deployment-wide,
	 * but `doconchain_project_uuid` holds whichever vendor's id created the row, so the switch
	 * says "DocuSign" for documents DocuSign has never heard of. Asking it anyway gets a
	 * malformed-GUID refusal that every call site here swallows, and the document then reads as
	 * absent rather than as belonging to someone else.
	 */
	private readsFromDocusign(
		signingMode: string | null | undefined,
		projectUuid: string | null | undefined
	): boolean {
		if (!usesDocusignForLiveSigning(signingMode)) return false
		return isDocusignEnvelopeIdShape((projectUuid ?? "").trim())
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

		const requireReadableSeal = !usesDocusignForLiveSigning(row.signingMode)

		if (row.notarizedFileObjectId) {
			const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
			if (this.isCompletedNotarizedPdfBytes(stored, { requireReadableSeal })) {
				this.notarizedProbeCache.delete(projectId)
				return true
			}
			if (this.isValidPdfBuffer(stored)) {
				await this.clearInvalidStoredNotarizedPdf(projectId)
			}
		}

		if (this.readsFromDocusign(row.signingMode, projectUuid)) {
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
		},
		projectUuid: string,
		opts?: { skipStoredCopy?: boolean; requireReadableSeal?: boolean }
	): Promise<Buffer | null> {
		const sealOpts = { requireReadableSeal: opts?.requireReadableSeal }

		if (!opts?.skipStoredCopy && row.notarizedFileObjectId) {
			try {
				const stored = await this.files.readStoredFileBuffer(row.notarizedFileObjectId)
				if (this.isCompletedNotarizedPdfBytes(stored, sealOpts)) return stored
				// **Not accepted is not the same as not worth keeping.** Dropping the reference here
				// made a read path do a write: a copy that is merely unfinished — an acknowledgment
				// form whose Doc./Page./Book. lines are still blank hard-fails above — was deleted on
				// every View, re-fetched over a 9-page vault scan, re-archived, and deleted again on
				// the next View. The cache could never warm, so every View paid full price.
				//
				// The rejection already did its job: these bytes are not served. `archiveQuicksignProjectPdf`
				// re-validates before it trusts the reference, so leaving it costs one S3 read and
				// saves the scan once a sealed copy does land.
			} catch {
				// Unreadable is different — the reference points at nothing, so it is genuinely stale.
				await this.clearInvalidStoredNotarizedPdf(row.id).catch(() => undefined)
			}
		}

		if (!opts?.skipStoredCopy) {
			this.scheduleArchiveToS3(row.id, { force: true })
		}

		// **The vendor that owns the document decides the read, not the env var.**
		// `usesDocusignForLiveSigning` is a deployment-wide switch, but both vendors write into
		// `doconchain_project_uuid` (`docusign-envelope-id.ts`), so on a `docusign` deployment a
		// DocOnChain-created document was handed to DocuSign, refused as a malformed GUID, and
		// the `return null` below ended the resolve — without ever asking the vault that actually
		// holds the instrument. Six attempts of that is a 425, and the ENP sees a View that loads
		// forever rather than a document.
		//
		// `4f04dfea` guarded the same mismatch at `getEnvelopeStatus`, the signer-facing read, and
		// called provider switching symmetric; this read was the half it missed. Deciding by id
		// shape keeps DocuSign documents on DocuSign and sends DocOnChain documents down the
		// DocOnChain path below, unchanged.
		if (this.readsFromDocusign(row.signingMode, projectUuid)) {
			try {
				const fromDs = await this.docusign.downloadCombinedPdf(projectUuid)
				if (this.isValidPdfBuffer(fromDs)) return fromDs
			} catch (error) {
				const msg = error instanceof Error ? error.message : String(error)
				this.log.warn(
					`Notarized PDF resolve skipped DocuSign envelope=${projectUuid}: ${msg.slice(0, 180)}`
				)
			}
			return null
		}

		if (usesDocusignForLiveSigning(row.signingMode)) {
			this.log.warn(
				`Notarized PDF resolve: project=${projectUuid} is not a DocuSign envelope id ` +
					`(DOCUMENT_SIGNING_PROVIDER=docusign) — reading it from DocOnChain, which created it`
			)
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
				})
				if (this.isCompletedNotarizedPdfBytes(fromDc, sealOpts)) return fromDc

				// **Vault bytes are DocOnChain's published sealed copy, and are trusted as such** —
				// the standing DocuSign's combined PDF already has above, where `isValidPdfBuffer`
				// alone is enough. The strict scan has two ways to say yes and a sealed document can
				// fail both: `pdfBinarySample` reads raw latin1 and never inflates a stream, so seal
				// text compressed by DocOnChain is invisible to it, and `document_password` is sent
				// only at project creation — a project created without one has no `/Encrypt` to fall
				// back on and can never be given one afterwards. That pair rejected a genuinely
				// notarized instrument on every attempt, permanently, and it reaches the ENP as a
				// View that never finishes rather than as an error.
				//
				// Not "accept anything": the relaxed check still rejects the shapes that matter —
				// the audit Certificate of Completion, the blank notarial template, and the
				// qLegal-footer interim copy. Logged when it is what let the document through,
				// because a missing `document_password` is a real provisioning fault and this is
				// the point where it would otherwise go quiet.
				if (sealOpts.requireReadableSeal && this.isCompletedNotarizedPdfBytes(fromDc, {})) {
					this.log.warn(
						`Notarized PDF accepted from DocOnChain vault on published-source trust ` +
							`project=${projectUuid} — no scannable seal block and no /Encrypt ` +
							`(check document_password provisioning for this project)`
					)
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
		// DocuSign / non-strict path: allow trusted completed source without latin1 seal text.
		return isAcceptableSealedNotarizedPdf(bytes, true)
	}
}

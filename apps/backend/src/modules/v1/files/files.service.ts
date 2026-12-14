import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Inject,
	Injectable,
	InternalServerErrorException,
	Logger,
	NotFoundException,
	Optional,
} from "@nestjs/common"
import { createHash, randomUUID } from "node:crypto"
import { createReadStream, createWriteStream } from "node:fs"
import { readFile, stat, unlink, writeFile } from "node:fs/promises"
import * as os from "node:os"
import { basename, join } from "node:path"
import { finished, pipeline } from "node:stream/promises"
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm"
import type { Express, Response } from "express"

import {
	canAccessRenSessionRecording,
	MANUAL_ID_IMAGE_MAX_BYTES,
	pdfIsEncrypted,
	type AdminUploadEnpCommissionCertificateFields,
	type AdminUploadEnpCommissionCertificateResult,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	clientTokenLedger,
	commissionHearingRooms,
	dmConversations,
	dmMessages,
	documentReviewRequestFiles,
	documentReviewRequests,
	enpCommissionApplicationDocuments,
	enpCommissionApplications,
	enpCommissions,
	enpProfiles,
	fileObjects,
	fileScanJobs,
	notarizedDocumentRevisions,
	paymentIntents,
	presignedPdfEvidence,
	qsignDocumentAccess,
	quicksignProjects,
	subOrgs,
	users,
} from "@repo/db/schema"
import { PdfSanitizeError } from "@repo/signing"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import { rethrowOrpcAsHttpException } from "@/common/orpc/http-exception-to-orpc"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { pdfSanitizeToHttp, sanitizePdfBytes } from "@/common/signing/sanitize-pdf"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"
import { assertEnpCanNotarize } from "@/modules/v1/appointments/lib/assert-enp-can-notarize"
import { resolveRecordingAccessUntil } from "@/modules/v1/appointments/lib/recording-access-extension-state"
import {
	appointmentAcceptsQuotePaymentProof,
	isRenMeetingExtensionPayment,
} from "@/modules/v1/appointments/lib/ren-meeting-extension"
import { enpCanUploadForClient } from "@/modules/v1/document-review-requests/lib/enp-clients"
import { isCommissionApplicationsModuleEnabled } from "@/modules/v1/platform-modules/lib/commission-applications-module"
import { QuoteExternalPaymentService } from "@/modules/v1/quote-external-payment/quote-external-payment.service"
import { isCtcSourceCopyLockedForViewer } from "@/modules/v1/document-review-requests/lib/ctc-download-gate"
import { convertDocxBufferToPdfWithPdfLib } from "@/modules/v1/legal-templates/docx-buffer-to-pdf"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import { isSessionRoomGuestForAppointment } from "@/modules/v1/sessions/lib/is-session-room-guest"
import {
	assertSameFirmOrIndependent,
	FIRM_OPEN_POOL_MESSAGE,
	firmSubOrgIdForClientUser,
} from "@/modules/v1/sub-orgs/lib/firm-scope"
import { isQuanbyBankTransfer } from "@/modules/v1/tokens/lib/external-token-purchase-state"

import { loadPlatformRole } from "../messages/lib/dm-pair-projection"
import { isDmStaffAudience, isStaffPlatformRole } from "../messages/lib/staff-projection"
import { canAccessConversation } from "../messages/lib/team-thread"
import { type AiCompressionReport } from "./ai-compression-agent"
import { AiCompressionAgentService } from "./ai-compression-agent.service"
import {
	buildDocumentStorageKey,
	neutralStaffStorageFileName,
	safeOriginalFileName,
	STAFF_STORAGE_LABELS,
} from "./document-storage-key"
import {
	assertFileSizeForBucket,
	assertFileSizeForPurpose,
	assertMimeAllowedForBucket,
	assertMimeAllowedForPurpose,
	assertPurposeForBucket,
	DM_ATTACHMENT_MAX_BYTES,
	isQlegalFilePurpose,
	type QlegalFileBucket,
	type QlegalFilePurpose,
	CONVERTIBLE_OFFICE_MIMES,
} from "./file-buckets"
import { FILE_STORAGE_ADAPTER, type FileStorageAdapter } from "./file-storage.adapter"
import { GotenbergService } from "./gotenberg.service"
import { dmFileUrlSqlPattern } from "./lib/dm-file-url"
import { downloadFileName, signedUrlResponseOverrides } from "./lib/file-response-headers"
import { fileTenantScope } from "./lib/file-tenant-scope"
import {
	capturePresignedPdf,
	isPresignedPdfPurpose,
	presignedOriginalKey,
	presignedSignatureRecords,
	presignedUploadInfo,
	sniffNotarizationUploadMime,
	type PresignedPdfCapture,
	type PresignedPdfUploadInfo,
} from "./lib/presigned-pdf"
import { sniffManualIdImageMime } from "./lib/sniff-manual-id-image"
import { resolveDocumentStorageLabels } from "./resolve-document-storage-labels"
import {
	readUploadHead,
	withSniffedCommissionCertificateMime,
	withSniffedDmAttachmentMime,
} from "./sniff-upload-mime"
import {
	conversionFileName,
	conversionKindOf,
	OFFICE_CONVERSION_UNAVAILABLE_MESSAGE,
	pdfNameFor,
} from "./upload-pdf-conversion"

export type FileUploadResult = {
	fileObjectId: string
	compression?: AiCompressionReport
	/**
	 * Present when the uploaded PDF already carried a digital signature (Dropbox Sign, DocuSign,
	 * Adobe, …). The file was stored byte for byte and its original kept on record; the client
	 * shows `notice` (non-blocking).
	 */
	priorSignatures?: PresignedPdfUploadInfo
}

function splitClientDisplayName(name: string): { firstName: string; lastName: string } {
	const trimmed = name.trim()
	const parts = trimmed.split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Client", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

async function sha256File(filePath: string): Promise<string> {
	const hash = createHash("sha256")
	const rs = createReadStream(filePath)
	rs.on("data", (chunk: string | Buffer) => {
		hash.update(typeof chunk === "string" ? Buffer.from(chunk) : chunk)
	})
	await finished(rs)
	return hash.digest("hex")
}

const BUCKETS = ["qlegal-kyc", "qlegal-documents", "qlegal-sessions"] as const
const BUCKET_SET = new Set<string>(BUCKETS)

/** Same-origin path stored on `users.image`; the web edge routes `/api` to Nest. */
export function profilePhotoUrl(fileObjectId: string): string {
	return `/api/v1/profile-photos/${fileObjectId}`
}

const PROFILE_PHOTO_URL_PATTERN = /\/v1\/profile-photos\/([0-9a-f-]{36})(?:[/?#]|$)/i

function profilePhotoIdFromUrl(url: string | null | undefined): string | null {
	if (!url) return null
	return PROFILE_PHOTO_URL_PATTERN.exec(url)?.[1] ?? null
}

/** Deletes the multer temp file; it may already be gone (`uploadMultipart` removes it). */
export async function discardTempUpload(file: Express.Multer.File | undefined): Promise<void> {
	if (!file?.path) return
	await unlink(file.path).catch(() => undefined)
}

function parseBucket(v: unknown): QlegalFileBucket {
	if (typeof v !== "string" || !BUCKET_SET.has(v)) {
		throw new BadRequestException("Invalid bucket")
	}
	return v as QlegalFileBucket
}

function parsePurpose(v: unknown): QlegalFilePurpose {
	if (typeof v !== "string" || !isQlegalFilePurpose(v)) {
		throw new BadRequestException("Invalid purpose")
	}
	return v
}

function shouldForceVideoMp4(row: { purpose: string | null; mime: string | null }): boolean {
	if (row.purpose === "session_recording") return true
	const mime = typeof row.mime === "string" ? row.mime.trim().toLowerCase() : ""
	return mime.startsWith("video/")
}

/** T-013: presigned-GET response type and disposition for a `file_objects` row. */
function signedResponseOverrides(row: {
	id: string
	s3Key: string
	purpose: string | null
	mime: string | null
}) {
	return signedUrlResponseOverrides({
		mime: row.mime,
		...(shouldForceVideoMp4(row) ? { forcedContentType: "video/mp4" } : {}),
		fileName: downloadFileName({ s3Key: row.s3Key, mime: row.mime, fileId: row.id }),
	})
}

/** T-009 L-d: a non-staff viewer asked for a signed URL to a staff-owned file. */
export const STAFF_FILE_NO_SIGNED_URL_MESSAGE = "This file can't be opened here."

@Injectable()
export class FilesService {
	private readonly logger = new Logger(FilesService.name)

	constructor(
		@Inject(FILE_STORAGE_ADAPTER)
		private readonly storage: FileStorageAdapter,
		private readonly compressionAgent: AiCompressionAgentService,
		private readonly quoteExternalPayment: QuoteExternalPaymentService,
		@Optional()
		@Inject(EMAIL_ADAPTER)
		private readonly email?: EmailAdapter,
		@Optional()
		private readonly gotenberg?: GotenbergService
	) {}

	/**
	 * VD-28 — turns an appointment document upload into a PDF before it is checked and stored.
	 *
	 * Office documents and JPEG/PNG/TIFF/BMP/GIF go to Gotenberg. If Gotenberg is not
	 * configured, fails or times out:
	 * - images are left as they are, and the AI Compression Agent turns JPEG/PNG into PDF as
	 *   before;
	 * - DOCX is converted with mammoth + pdf-lib;
	 * - any other Office type is refused with a 400.
	 * The upload's temp file is replaced by the PDF; the original temp file is removed.
	 */
	private async convertAppointmentUploadToPdf(
		file: Express.Multer.File
	): Promise<Express.Multer.File> {
		const kind = conversionKindOf(file.mimetype, file.originalname)
		if (!kind) return file

		let pdf: Buffer | null = null
		const gotenberg = this.gotenberg
		if (gotenberg?.isEnabled()) {
			try {
				const source = await readFile(file.path)
				pdf = await gotenberg.convertToPdf(
					source,
					conversionFileName(file.mimetype, file.originalname)
				)
			} catch (error) {
				gotenberg.logFailure(`Gotenberg conversion failed for ${kind} upload`, error)
				pdf = null
			}
		}

		if (!pdf && kind === "image") return file

		if (!pdf && kind === "docx") {
			try {
				const source = await readFile(file.path)
				pdf = (await convertDocxBufferToPdfWithPdfLib(source)).buffer
			} catch {
				// As before: a DOCX that cannot be converted is stored as a DOCX.
				this.logger.warn("DOCX upload stored unconverted: fallback conversion failed")
				return file
			}
		}

		if (!pdf) {
			await unlink(file.path).catch(() => undefined)
			throw new BadRequestException(OFFICE_CONVERSION_UNAVAILABLE_MESSAGE)
		}

		const tmpPath = join(os.tmpdir(), `converted-${randomUUID()}.pdf`)
		await writeFile(tmpPath, pdf)
		await unlink(file.path).catch(() => undefined)
		return {
			...file,
			path: tmpPath,
			filename: basename(tmpPath),
			mimetype: "application/pdf",
			size: pdf.length,
			originalname: pdfNameFor(file.originalname),
		} as Express.Multer.File
	}

	async uploadMultipart(args: {
		subOrgId: string
		userId: string
		file: Express.Multer.File
		rawBucket: unknown
		rawPurpose: unknown
		bodySubOrgId?: unknown
		allowLegalTemplateUpload?: boolean
		/**
		 * Prefer this user for the person folder (e.g. notary on client→ENP uploads).
		 * Defaults to `userId` (file owner).
		 */
		storagePersonUserId?: string
		/**
		 * T-009 M2: fixed folder labels and a neutral file name in the storage key (staff DM
		 * uploads), so the key never carries a person's name. The original name is still stored.
		 */
		neutralStorageKey?: boolean
	}): Promise<FileUploadResult> {
		const bucket = parseBucket(args.rawBucket)
		const purpose = parsePurpose(args.rawPurpose)

		if (purpose === "commission_application" || purpose === "commission_opposition") {
			if (!(await isCommissionApplicationsModuleEnabled())) {
				throw new BadRequestException("The Commission Applications module is currently disabled.")
			}
		}

		if (
			args.bodySubOrgId !== undefined &&
			args.bodySubOrgId !== null &&
			String(args.bodySubOrgId) !== args.subOrgId
		) {
			throw new BadRequestException("sub_org_id in form must match query sub_org_id")
		}

		assertPurposeForBucket(bucket, purpose)
		if (purpose === "legal_template_upload" && !args.allowLegalTemplateUpload) {
			throw new BadRequestException(
				"Legal template uploads must use the ENP legal-template upload endpoint"
			)
		}
		// VD-28: before the ZIP check below, which would refuse an XLSX, PPTX or ODT as a ZIP
		// bundle. Afterwards an Office upload is the PDF it was converted to.
		if (purpose === "appointment_attachment") {
			args = { ...args, file: await this.convertAppointmentUploadToPdf(args.file) }
		}

		// T-013: a QChat attachment is stored and served as what its bytes are; SVG, HTML and
		// anything else off the allow-list is refused whatever the client called it.
		let file = args.file
		if (purpose === "dm_attachment") {
			try {
				file = await withSniffedDmAttachmentMime(args.file)
			} catch (error) {
				await unlink(args.file.path).catch(() => undefined)
				throw error
			}
		}
		// A document to notarize is typed by its bytes: `%PDF` is a PDF whatever its name or MIME
		// (Dropbox / DocuSign downloads often have none), and a ZIP bundle gets a clear message.
		if (isPresignedPdfPurpose(purpose)) {
			try {
				const head = await readUploadHead(args.file.path, 1024)
				file = {
					...file,
					mimetype: sniffNotarizationUploadMime(head, {
						mime: file.mimetype,
						fileName: file.originalname,
					}),
				}
			} catch (error) {
				await unlink(args.file.path).catch(() => undefined)
				throw error
			}
		}
		assertMimeAllowedForBucket(bucket, file.mimetype)
		assertMimeAllowedForPurpose(purpose, file.mimetype)
		// VD-28: the new Office types are for appointment documents only, where they become PDF.
		if (
			purpose !== "appointment_attachment" &&
			CONVERTIBLE_OFFICE_MIMES.has(file.mimetype.toLowerCase())
		) {
			throw new BadRequestException(
				`MIME type "${file.mimetype}" is not allowed for purpose "${purpose}"`
			)
		}
		assertFileSizeForBucket(bucket, args.file.size)
		assertFileSizeForPurpose(purpose, args.file.size)

		let uploadPath = args.file.path
		let uploadMime = file.mimetype
		let uploadSize = args.file.size
		let uploadOriginalName = args.file.originalname
		let compressionReport: AiCompressionReport | undefined
		let compressedTempPath: string | undefined

		// A PDF signed elsewhere: fingerprint the untouched bytes and read its signatures before
		// anything else looks at the file. Nothing below rewrites a signed PDF (the sanitizer
		// returns it as-is, the AI Compression Agent skips it), which is checked again at storage.
		let presigned: PresignedPdfCapture | null = null
		if (isPresignedPdfPurpose(purpose) && file.mimetype === "application/pdf") {
			const bytes = new Uint8Array(await readFile(args.file.path))
			// Every document to notarize, signed or not: an open- or owner-password (or signed, then
			// encrypted) PDF is refused before anything is stored or recorded. Nothing downstream
			// decrypts it, and its signatures are not evidence of a file we can seal.
			if (pdfIsEncrypted(bytes)) {
				await unlink(args.file.path).catch(() => undefined)
				throw pdfSanitizeToHttp(new PdfSanitizeError("PDF_ENCRYPTED"))
			}
			presigned = capturePresignedPdf(bytes)
		}

		if (purpose === "qs_original" && file.mimetype === "application/pdf") {
			// Repair or refuse before anything is stored, so the preview, the placement backdrop and
			// Complete all read the same bytes. An encrypted or corrupt file is a 400, not a 500
			// later at Complete. Local temp file only.
			try {
				const sanitized = await sanitizePdfBytes(await readFile(args.file.path), "upload")
				await writeFile(args.file.path, sanitized)
				uploadSize = sanitized.length
				assertFileSizeForBucket(bucket, uploadSize)
				assertFileSizeForPurpose(purpose, uploadSize)
			} catch (error) {
				await unlink(args.file.path).catch(() => undefined)
				if (error instanceof PdfSanitizeError) throw pdfSanitizeToHttp(error)
				throw error
			}
		}

		const compression = await this.compressionAgent.optimizeUpload({
			filePath: args.file.path,
			mime: file.mimetype,
			originalName: args.file.originalname,
			originalSizeBytes: uploadSize,
			purpose,
		})

		if (compression) {
			compressionReport = {
				agent: compression.agent,
				version: compression.version,
				status: compression.status,
				originalBytes: compression.originalBytes,
				finalBytes: compression.finalBytes,
				savedBytes: compression.savedBytes,
				reason: compression.reason,
			}
			if (compression.status === "applied" && compression.outputPath) {
				compressedTempPath = compression.outputPath
				uploadPath = compression.outputPath
				uploadMime = compression.mime
				uploadSize = compression.finalBytes
				if (compression.suggestedFileName) {
					uploadOriginalName = compression.suggestedFileName
				}
				assertFileSizeForBucket(bucket, uploadSize)
				assertFileSizeForPurpose(purpose, uploadSize)
			}
		}

		const sha256 = await sha256File(uploadPath)
		if (presigned && (uploadPath !== args.file.path || sha256 !== presigned.sha256)) {
			// Never expected: a signed PDF must reach storage byte for byte.
			await unlink(args.file.path).catch(() => undefined)
			await this.compressionAgent.cleanupOutput(compressedTempPath)
			throw new InternalServerErrorException("The signed PDF changed before it was stored.")
		}
		const objectId = randomUUID()
		const labels = args.neutralStorageKey
			? STAFF_STORAGE_LABELS
			: await resolveDocumentStorageLabels({
					subOrgId: args.subOrgId,
					preferredUserId: args.storagePersonUserId ?? args.userId,
				})
		const s3Key = buildDocumentStorageKey({
			orgName: labels.orgName,
			personName: labels.personName,
			subOrgId: args.subOrgId,
			objectId,
			originalName: args.neutralStorageKey
				? neutralStaffStorageFileName(uploadOriginalName)
				: uploadOriginalName,
		})

		// Everything this upload has put in storage, removed again if the upload then fails (a
		// failed evidence insert must not leave the object or its `.signed-original` behind).
		const storedKeys: string[] = []
		let committed = false
		try {
			if (presigned) {
				// Evidence first: the untouched original, kept beside the upload. A failure here fails
				// the upload, because the notice promises the original is on record.
				await this.storage.putObjectFromFile({
					bucket,
					key: presignedOriginalKey(s3Key),
					subOrgId: args.subOrgId,
					filePath: args.file.path,
					contentType: "application/pdf",
				})
				storedKeys.push(presignedOriginalKey(s3Key))
			}
			if (compression?.status === "applied") {
				try {
					await this.storage.putObjectFromFile({
						bucket,
						key: `${s3Key}.original`,
						subOrgId: args.subOrgId,
						filePath: args.file.path,
						contentType: file.mimetype,
					})
					storedKeys.push(`${s3Key}.original`)
				} catch (error) {
					this.logger.warn(
						`AI Compression Agent could not store original sidecar for ${objectId}: ${
							error instanceof Error ? error.message : "unknown"
						}`
					)
				}
			}

			await this.storage.putObjectFromFile({
				bucket,
				key: s3Key,
				subOrgId: args.subOrgId,
				filePath: uploadPath,
				contentType: uploadMime,
			})
			storedKeys.push(s3Key)

			const row = await db.transaction(async tx => {
				const [created] = await tx
					.insert(fileObjects)
					.values({
						id: objectId,
						subOrgId: args.subOrgId,
						ownerUserId: args.userId,
						bucket,
						s3Key,
						mime: uploadMime,
						sizeBytes: uploadSize,
						sha256,
						purpose,
						virusScanStatus: "pending",
					})
					.returning({ id: fileObjects.id })

				await tx.insert(fileScanJobs).values({ fileObjectId: created!.id })
				if (presigned) {
					await tx.insert(presignedPdfEvidence).values({
						fileObjectId: created!.id,
						subOrgId: args.subOrgId,
						originalS3Key: presignedOriginalKey(s3Key),
						originalSha256: presigned.sha256,
						originalSizeBytes: presigned.sizeBytes,
						signatureCount: presigned.summary.signatures.length,
						certified: presigned.summary.certified,
						docMdpPermission: presigned.summary.docMdpPermission,
						provider: presigned.summary.provider,
						signatures: presignedSignatureRecords(presigned.summary),
						detectedAt: new Date(),
					})
				}
				return created
			})
			committed = true

			if (presigned) {
				// Counts only: never signer names, document text or hashes in the log.
				this.logger.log(
					`Pre-signed PDF kept on record for ${row!.id}: ${presigned.summary.signatures.length} signature(s), certified=${presigned.summary.certified}`
				)
			}
			return {
				fileObjectId: row!.id,
				...(compressionReport ? { compression: compressionReport } : {}),
				...(presigned ? { priorSignatures: presignedUploadInfo(presigned) } : {}),
			}
		} finally {
			if (!committed && storedKeys.length > 0) {
				await this.removeStoredKeys(bucket, args.subOrgId, storedKeys)
			}
			try {
				await unlink(args.file.path)
			} catch {
				// temp file may already be removed
			}
			await this.compressionAgent.cleanupOutput(compressedTempPath)
		}
	}

	/**
	 * Best-effort removal of objects an upload stored before it failed (no row points at them).
	 * A failed delete is logged by key count only and never masks the upload's own error.
	 */
	private async removeStoredKeys(
		bucket: QlegalFileBucket,
		subOrgId: string,
		keys: string[]
	): Promise<void> {
		let failed = 0
		for (const key of keys) {
			try {
				await this.storage.deleteObject({ bucket, key, subOrgId })
			} catch {
				failed += 1
			}
		}
		if (failed > 0) {
			this.logger.warn(
				`Could not remove ${failed} of ${keys.length} object(s) left by a failed upload`
			)
		}
	}

	/**
	 * Resolves the sub_org_id that a client document-review upload should land in
	 * by looking up the picked notary's certified ENP profile. This lets clients
	 * upload appointment attachments without having (or needing) a sub-org of
	 * their own; the file lives under the notary who will review it.
	 */
	async uploadAppointmentAttachmentForNotary(args: {
		notaryUserId: string
		userId: string
		file: Express.Multer.File
		/**
		 * ENP-initiated uploads are already limited to clients the ENP has worked
		 * with or clients of their firm. Firm pairing is the client-booking rule
		 * and rejects those same clients when their active workspace is personal.
		 */
		skipFirmPairing?: boolean
		/**
		 * Uploader's active workspace. Public/personal clients pair with the ENP's
		 * personal practice (QUA-294); firm context keeps strict firm pairing.
		 */
		clientActiveContext?: "personal" | "firm" | null
		/**
		 * T-007: for a notarization upload the ENP is checked before anything is stored, with the
		 * same refusal as the review create (`assertEnpCanNotarize`), so a revoked or unapproved
		 * ENP never leaves an orphaned attachment behind. Consultation uploads (lawyers too) skip it.
		 */
		appointmentPurpose?: "notarization" | "consultation"
	}): Promise<FileUploadResult> {
		if (args.appointmentPurpose === "notarization") await assertEnpCanNotarize(args.notaryUserId)
		const [notary] = await db
			.select({
				subOrgId: enpProfiles.subOrgId,
				certificateStatus: enpProfiles.certificateStatus,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(and(eq(enpProfiles.userId, args.notaryUserId), isNull(users.deletedAt)))
			.limit(1)

		if (!notary) {
			throw new BadRequestException("Selected notary is not available")
		}
		if (notary.certificateStatus !== "certified") {
			throw new BadRequestException("Selected notary is not certified")
		}

		if (!args.skipFirmPairing) {
			try {
				await assertSameFirmOrIndependent(
					args.userId,
					args.notaryUserId,
					args.clientActiveContext !== undefined
						? { clientActiveContext: args.clientActiveContext }
						: undefined
				)
			} catch (error) {
				rethrowOrpcAsHttpException(error)
			}
		}

		return this.uploadMultipart({
			subOrgId: notary.subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "appointment_attachment",
			storagePersonUserId: args.notaryUserId,
		})
	}

	/**
	 * Secretary uploads a document-review attachment owned by the client under the
	 * assigned ENP's sub-org (so create-on-behalf can assert client file ownership).
	 */
	async uploadAppointmentAttachmentForNotaryOnBehalf(args: {
		secretaryUserId: string
		clientUserId: string
		notaryUserId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		if (!(await secretaryCanActForEnp(args.secretaryUserId, args.notaryUserId))) {
			throw new BadRequestException("You can only upload for ENPs assigned to you")
		}
		const [client] = await db
			.select({ userId: clientProfiles.userId })
			.from(clientProfiles)
			.innerJoin(users, eq(users.id, clientProfiles.userId))
			.where(and(eq(clientProfiles.userId, args.clientUserId), isNull(users.deletedAt)))
			.limit(1)
		if (!client) {
			throw new BadRequestException("Client not found")
		}
		try {
			// Firm secretary flow: use firm membership, not the client's live personal/firm toggle.
			await assertSameFirmOrIndependent(args.clientUserId, args.notaryUserId, {
				clientActiveContext: "firm",
			})
		} catch (error) {
			rethrowOrpcAsHttpException(error)
		}
		return this.uploadAppointmentAttachmentForNotary({
			notaryUserId: args.notaryUserId,
			userId: args.clientUserId,
			file: args.file,
			skipFirmPairing: true,
		})
	}

	/**
	 * ENP uploads an already-prepared document for one of their clients. Ownership is
	 * attributed to the client so the review files pass the client attachment checks.
	 */
	async uploadAppointmentAttachmentForClientByEnp(args: {
		enpUserId: string
		clientUserId: string
		clientEmail?: string
		activeContext?: "personal" | "firm" | null
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		if (
			!(await enpCanUploadForClient(
				args.enpUserId,
				args.clientUserId,
				args.clientEmail,
				args.activeContext
			))
		) {
			throw new BadRequestException("You can only upload for a registered client account")
		}
		return this.uploadAppointmentAttachmentForNotary({
			notaryUserId: args.enpUserId,
			userId: args.clientUserId,
			file: args.file,
			skipFirmPairing: true,
		})
	}

	/**
	 * Principal open-pool upload: stores under the client's personal sub-org so any
	 * certified ENP can view after the request is posted (via document-review access).
	 */
	async uploadOpenDocumentForClient(args: {
		userId: string
		activeContext?: "personal" | "firm" | null
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		if (args.activeContext === "firm" && (await firmSubOrgIdForClientUser(args.userId))) {
			throw new BadRequestException(FIRM_OPEN_POOL_MESSAGE)
		}
		const subOrgId = await this.ensureClientPersonalSubOrgId(args.userId)
		return this.uploadMultipart({
			subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "appointment_attachment",
		})
	}

	/**
	 * DM attachment upload for any authenticated conversation participant.
	 * Stores under the sender's ENP or personal client sub-org; peers gain access
	 * after the file id is referenced from a `dm_messages.file_url`.
	 */
	async uploadDmAttachment(args: {
		conversationId: string
		userId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		const [conv] = await db
			.select({
				kind: dmConversations.kind,
				lowUserId: dmConversations.lowUserId,
				highUserId: dmConversations.highUserId,
				customerUserId: dmConversations.customerUserId,
				mergedIntoConversationId: dmConversations.mergedIntoConversationId,
			})
			.from(dmConversations)
			.where(eq(dmConversations.id, args.conversationId))
			.limit(1)
		if (!conv) {
			throw new BadRequestException("Conversation not found")
		}
		// T-008 §6.1 (review M3): team threads admit every current team staff member; the DB role
		// is read per request, so a demoted staff member is refused at once.
		const platformRole = conv.kind === "team" ? await loadPlatformRole(args.userId) : null
		if (!canAccessConversation({ userId: args.userId, platformRole }, conv)) {
			throw new BadRequestException("You are not a participant in this conversation")
		}
		if (args.file.size > DM_ATTACHMENT_MAX_BYTES) {
			throw new BadRequestException(
				`Attachment must be ${Math.floor(DM_ATTACHMENT_MAX_BYTES / (1024 * 1024))}MB or smaller`
			)
		}

		const subOrgId = await this.resolveUploaderSubOrgId(args.userId)
		const [uploader] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, args.userId))
			.limit(1)
		return this.uploadMultipart({
			subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "dm_attachment",
			// T-009 M2: a staff upload's storage key never carries the staff member's name.
			neutralStorageKey: isStaffPlatformRole(uploader?.platformRole),
		})
	}

	async uploadLegalTemplateForEnp(args: {
		userId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, args.userId))
			.limit(1)

		if (!enp?.subOrgId) {
			throw new BadRequestException("Legal template uploads require an ENP profile")
		}

		return this.uploadMultipart({
			subOrgId: enp.subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "legal_template_upload",
			allowLegalTemplateUpload: true,
		})
	}

	/**
	 * Applicant / ENP uploads a Supreme Court commission status certificate.
	 * - none / rejected / pending / revoked → queues Superadmin review (`pending`)
	 * - approved → replaces the on-file bytes and keeps `approved` (no demotion; used when
	 *   storage objects are missing or the ENP needs to refresh the file)
	 *
	 * A revoked certificate's replacement goes to `pending` and is never approved here; the active
	 * revocation marker stays until a superadmin re-approves (T-007). The write is conditional on
	 * the revision read first, so an upload racing a revoke can not clear or overwrite it: the
	 * loser gets a conflict and tries again against the current state.
	 */
	async uploadEnpCommissionCertificate(args: {
		userId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string; status: "pending" | "approved" }> {
		try {
			return await this.storeEnpCommissionCertificate(args)
		} finally {
			// A refusal before storage leaves the multer temp file behind otherwise.
			await discardTempUpload(args.file)
		}
	}

	private async storeEnpCommissionCertificate(args: {
		userId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string; status: "pending" | "approved" }> {
		const [enp] = await db
			.select({
				subOrgId: enpProfiles.subOrgId,
				courseCompletedAt: enpProfiles.courseCompletedAt,
				status: enpProfiles.commissionCertificateStatus,
				revision: enpProfiles.commissionCertificateRevision,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, args.userId))
			.limit(1)

		if (!enp?.subOrgId) {
			throw new BadRequestException("Start the ENP application before uploading a certificate")
		}

		const file = await withSniffedCommissionCertificateMime(args.file)
		const { fileObjectId } = await this.uploadMultipart({
			subOrgId: enp.subOrgId,
			userId: args.userId,
			file,
			rawBucket: "qlegal-documents",
			rawPurpose: "enp_commission_certificate",
		})

		const now = new Date()
		const keepApproved = enp.status === "approved"
		const nextRevision = sql`${enpProfiles.commissionCertificateRevision} + 1`

		const [updated] = await db
			.update(enpProfiles)
			.set(
				keepApproved
					? {
							commissionCertificateFileObjectId: fileObjectId,
							commissionCertificateSubmittedAt: now,
							commissionCertificateNoticeDismissedAt: now,
							commissionCertificateUploadedByUserId: null,
							commissionCertificateRevision: nextRevision,
							updatedAt: now,
						}
					: {
							commissionCertificateFileObjectId: fileObjectId,
							commissionCertificateStatus: "pending",
							commissionCertificateSubmittedAt: now,
							commissionCertificateReviewedAt: null,
							commissionCertificateReviewedByUserId: null,
							commissionCertificateRejectionReason: null,
							commissionCertificateNoticeDismissedAt: now,
							commissionCertificateUploadedByUserId: null,
							commissionCertificateRevision: nextRevision,
							updatedAt: now,
						}
			)
			.where(
				and(
					eq(enpProfiles.userId, args.userId),
					eq(enpProfiles.commissionCertificateStatus, enp.status),
					eq(enpProfiles.commissionCertificateRevision, enp.revision ?? 0)
				)
			)
			.returning({ userId: enpProfiles.userId })
		if (!updated) {
			await this.discardStoredUpload(fileObjectId)
			throw new ConflictException(
				"Your certificate status changed while you were uploading. Refresh the page and upload it again."
			)
		}

		return { fileObjectId, status: keepApproved ? "approved" : "pending" }
	}

	/**
	 * A superadmin uploads a commission certificate for a lawyer or client user (T-007 scope
	 * addition); it is approved at once. The target and the replace rule are checked before any
	 * bytes are stored; the file goes through the same `enp_commission_certificate` storage and
	 * type/size validation as the user's own upload, owned by the target user. The approval and its
	 * audit row then commit together, and the one notice email follows.
	 */
	async adminUploadEnpCommissionCertificateForUser(args: {
		actorUserId: string
		file: Express.Multer.File
		fields: AdminUploadEnpCommissionCertificateFields
	}): Promise<AdminUploadEnpCommissionCertificateResult> {
		try {
			return await this.storeAdminEnpCommissionCertificate(args)
		} finally {
			// Refusals before storage (target, flags, type) must not leave the temp file behind.
			await discardTempUpload(args.file)
		}
	}

	/**
	 * Super admin uploads one side of a government ID HyperVerge does not support, for the manual
	 * ID record. Stored in `qlegal-kyc` as the target user's `kyc_id` file (like HyperVerge
	 * artifacts). Images only (JPEG, PNG, WebP, by their bytes), at most 10 MB. Nothing about the
	 * profile changes until the manual ID is saved.
	 */
	async adminUploadManualIdImage(args: {
		targetUserId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		try {
			if (args.file.size > MANUAL_ID_IMAGE_MAX_BYTES) {
				throw new BadRequestException("The image is larger than 10 MB.")
			}
			const mime = sniffManualIdImageMime(await readUploadHead(args.file.path, 16))
			if (!mime) {
				throw new BadRequestException("Upload a JPEG, PNG or WebP image of the ID.")
			}
			const [target] = await db
				.select({ id: users.id })
				.from(users)
				.where(and(eq(users.id, args.targetUserId), isNull(users.deletedAt)))
				.limit(1)
			if (!target) throw new NotFoundException("User not found.")
			const subOrgId = await this.ensureKycOwnerSubOrgId(target.id)
			const stored = await this.uploadMultipart({
				subOrgId,
				userId: target.id,
				file: { ...args.file, mimetype: mime },
				rawBucket: "qlegal-kyc",
				rawPurpose: "kyc_id",
			})
			return { fileObjectId: stored.fileObjectId }
		} finally {
			await discardTempUpload(args.file)
		}
	}

	private async storeAdminEnpCommissionCertificate(args: {
		actorUserId: string
		file: Express.Multer.File
		fields: AdminUploadEnpCommissionCertificateFields
	}): Promise<AdminUploadEnpCommissionCertificateResult> {
		const { userId, replace, clearRevocation, expectedRevision } = args.fields
		// Loaded on use: the admin lib builds table aliases at import time, which specs that mock
		// the schema for the rest of this service can not provide.
		const {
			approveCommissionCertificateUploadedForUser,
			getEnpCommissionCertificate,
			loadAdminCertificateUploadTarget,
		} = await import("@/modules/v1/admin/lib/enp-commission-certificates")
		const { deliverEnpCommissionAdminUploadNotice } =
			await import("@/modules/v1/admin/lib/enp-commission-admin-upload-notice")
		const target = await loadAdminCertificateUploadTarget(userId, {
			replace,
			clearRevocation,
			expectedRevision,
		})

		const file = await withSniffedCommissionCertificateMime(args.file)
		const { fileObjectId } = await this.uploadMultipart({
			subOrgId: target.subOrgId,
			userId,
			file,
			rawBucket: "qlegal-documents",
			rawPurpose: "enp_commission_certificate",
		})

		let result: Awaited<ReturnType<typeof approveCommissionCertificateUploadedForUser>>
		try {
			result = await approveCommissionCertificateUploadedForUser({
				userId,
				actorUserId: args.actorUserId,
				fileObjectId,
				replace,
				clearRevocation,
				expectedRevision,
				checkedRevision: target.revision,
			})
		} catch (error) {
			// The approval transaction failed (a 409 or a failed audit) after the bytes were stored:
			// nothing points at the file. Only this call is wrapped: once it returns the approval has
			// committed and the profile points at the file, so it must never be discarded after that.
			await this.discardStoredUpload(fileObjectId)
			throw error
		}
		const certificate = await getEnpCommissionCertificate(userId)
		await deliverEnpCommissionAdminUploadNotice({
			email: this.email,
			log: this.logger,
			userId,
			approvedAt: result.approvedAt,
			certificate,
		})
		return { certificate, replaced: result.replaced }
	}

	/**
	 * Removes a just-stored upload that nothing will point at (T-007 review): its `file_objects`
	 * row (scan jobs and pre-signed evidence cascade) and the stored object, plus a compression
	 * `.original` or pre-signed `.signed-original` sidecar if one was written. Best effort: a failure is logged, never thrown over the caller's error.
	 */
	private async discardStoredUpload(fileObjectId: string): Promise<void> {
		try {
			const [row] = await db.delete(fileObjects).where(eq(fileObjects.id, fileObjectId)).returning({
				bucket: fileObjects.bucket,
				s3Key: fileObjects.s3Key,
				subOrgId: fileObjects.subOrgId,
			})
			if (!row) return
			const bucket = row.bucket as QlegalFileBucket
			const { subOrgId } = row
			await this.storage.deleteObject({ bucket, key: row.s3Key, subOrgId })
			await this.storage.deleteObject({ bucket, key: `${row.s3Key}.original`, subOrgId })
			await this.storage.deleteObject({ bucket, key: presignedOriginalKey(row.s3Key), subOrgId })
		} catch (error) {
			this.logger.warn(
				`discard stored upload ${fileObjectId} failed: ${error instanceof Error ? error.name : "unknown"}`
			)
		}
	}

	async uploadLawyerVerificationDocument(args: {
		userId: string
		file: Express.Multer.File
		purpose: "lawyer_ibp_card" | "lawyer_mcle_certificate" | "lawyer_ptr_receipt"
	}): Promise<{ fileObjectId: string }> {
		const columnMap = {
			lawyer_ibp_card: "ibpCardFileObjectId",
			lawyer_mcle_certificate: "mcleCardFileObjectId",
			lawyer_ptr_receipt: "ptrReceiptFileObjectId",
		} as const

		const [enp] = await db
			.select({
				subOrgId: enpProfiles.subOrgId,
				lawyerVerificationStatus: enpProfiles.lawyerVerificationStatus,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, args.userId))
			.limit(1)

		if (!enp?.subOrgId) {
			throw new BadRequestException("Start the ENP application before uploading lawyer documents")
		}
		if (enp.lawyerVerificationStatus === "approved") {
			throw new BadRequestException("Your lawyer verification is already approved")
		}

		const { fileObjectId } = await this.uploadMultipart({
			subOrgId: enp.subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: args.purpose,
		})

		await db
			.update(enpProfiles)
			.set({
				[columnMap[args.purpose]]: fileObjectId,
				updatedAt: new Date(),
			})
			.where(eq(enpProfiles.userId, args.userId))

		return { fileObjectId }
	}

	async submitLawyerVerification(userId: string): Promise<{ status: "pending" }> {
		const [enp] = await db
			.select({
				ibpCardFileObjectId: enpProfiles.ibpCardFileObjectId,
				mcleCardFileObjectId: enpProfiles.mcleCardFileObjectId,
				ptrReceiptFileObjectId: enpProfiles.ptrReceiptFileObjectId,
				lawyerVerificationStatus: enpProfiles.lawyerVerificationStatus,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)

		if (!enp) {
			throw new BadRequestException("Start the ENP application first")
		}
		if (enp.lawyerVerificationStatus === "approved") {
			throw new BadRequestException("Your lawyer verification is already approved")
		}
		if (!enp.ibpCardFileObjectId || !enp.mcleCardFileObjectId || !enp.ptrReceiptFileObjectId) {
			throw new BadRequestException(
				"Upload all three documents (IBP card, MCLE certificate, PTR receipt) before submitting"
			)
		}

		await db
			.update(enpProfiles)
			.set({
				lawyerVerificationStatus: "pending",
				lawyerVerificationSubmittedAt: new Date(),
				lawyerVerificationReviewedAt: null,
				lawyerVerificationReviewedByUserId: null,
				lawyerVerificationRejectionReason: null,
				updatedAt: new Date(),
			})
			.where(eq(enpProfiles.userId, userId))

		return { status: "pending" }
	}

	/** Client's proof of a direct (GCash, Maya, bank) payment; stored in their own workspace. */
	async uploadQuotePaymentProof(args: {
		userId: string
		appointmentId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		const [apt] = await db
			.select({
				clientUserId: appointments.clientUserId,
				status: appointments.status,
				quotePaymentChannel: appointments.quotePaymentChannel,
			})
			.from(appointments)
			.where(eq(appointments.id, args.appointmentId))
			.limit(1)
		if (!apt || apt.clientUserId !== args.userId) {
			throw new BadRequestException("Appointment not found")
		}
		const hasOpenRenExtensionIntent =
			apt.status === "in_session" || apt.status === "confirmed"
				? await this.hasOpenRenExtensionPaymentIntent(args.appointmentId)
				: false
		if (
			!appointmentAcceptsQuotePaymentProof({
				status: apt.status,
				quotePaymentChannel: apt.quotePaymentChannel,
				hasOpenRenExtensionIntent,
			})
		) {
			throw new BadRequestException("This quote does not accept proof of payment")
		}

		const { fileObjectId } = await this.uploadMultipart({
			subOrgId: await this.resolveUploaderSubOrgId(args.userId),
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "quote_payment_proof",
		})
		// The proof form is a second request. Record the file now so a failed
		// submit still keeps the quote out of the expiry sweep.
		await this.quoteExternalPayment.rememberUploadedProof(args.appointmentId, fileObjectId)
		return { fileObjectId }
	}

	/** Open direct-to-ENP checkout for the extra ₱50 that starts the next 30 minutes. */
	private async hasOpenRenExtensionPaymentIntent(appointmentId: string): Promise<boolean> {
		const open = await db
			.select({ metadata: paymentIntents.metadata })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.provider, "external"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
		return open.some(row => isRenMeetingExtensionPayment(row.metadata))
	}

	/** ENP's proof of a bank transfer to Quanby for a Qredit purchase or postpaid statement awaiting proof. */
	async uploadQreditPurchaseProof(args: {
		userId: string
		paymentIntentId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		const [intent] = await db
			.select({
				userId: paymentIntents.userId,
				purpose: paymentIntents.purpose,
				provider: paymentIntents.provider,
				status: paymentIntents.status,
			})
			.from(paymentIntents)
			.where(eq(paymentIntents.id, args.paymentIntentId))
			.limit(1)
		if (!intent || intent.userId !== args.userId) {
			throw new BadRequestException("Purchase not found")
		}
		if (!isQuanbyBankTransfer(intent) || intent.status !== "pending") {
			throw new BadRequestException("This purchase does not accept proof of payment")
		}

		const { fileObjectId } = await this.uploadMultipart({
			subOrgId: await this.resolveUploaderSubOrgId(args.userId),
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "qredit_purchase_proof",
		})
		return { fileObjectId }
	}

	/**
	 * ENP proof that they already refunded the client (attached when creating a postpaid waive).
	 * Bound to a usage ledger row the ENP owns; linked to the waive on create.
	 */
	async uploadPostpaidWaiveRefundProof(args: {
		userId: string
		ledgerEntryId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		const [ledger] = await db
			.select({
				id: clientTokenLedger.id,
				userId: clientTokenLedger.userId,
				postpaidTokens: clientTokenLedger.postpaidTokens,
			})
			.from(clientTokenLedger)
			.where(eq(clientTokenLedger.id, args.ledgerEntryId))
			.limit(1)
		if (!ledger || ledger.userId !== args.userId) {
			throw new BadRequestException("Usage row not found")
		}
		if (ledger.postpaidTokens <= 0) {
			throw new BadRequestException("This charge does not accept a refund proof")
		}

		const { fileObjectId } = await this.uploadMultipart({
			subOrgId: await this.resolveUploaderSubOrgId(args.userId),
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "postpaid_waive_refund_proof",
		})
		return { fileObjectId }
	}

	/** Proof of a bank transfer to Quanby to extend recording access. */
	async uploadRecordingExtensionProof(args: {
		userId: string
		paymentIntentId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		const [intent] = await db
			.select({
				userId: paymentIntents.userId,
				purpose: paymentIntents.purpose,
				provider: paymentIntents.provider,
				status: paymentIntents.status,
			})
			.from(paymentIntents)
			.where(eq(paymentIntents.id, args.paymentIntentId))
			.limit(1)
		if (!intent || intent.userId !== args.userId) {
			throw new BadRequestException("Extension request not found")
		}
		if (
			intent.provider !== "external" ||
			intent.purpose !== "recording_access_extension" ||
			intent.status !== "pending"
		) {
			throw new BadRequestException("This request does not accept proof of payment")
		}

		const { fileObjectId } = await this.uploadMultipart({
			subOrgId: await this.resolveUploaderSubOrgId(args.userId),
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "recording_extension_proof",
		})
		return { fileObjectId }
	}

	/** Streams the client's proof for a direct-to-ENP quote payment (client, ENP, or ENP secretary). */
	async openQuotePaymentProofStream(args: {
		userId: string
		appointmentId: string
		intentId?: string
	}) {
		const [apt] = await db
			.select({ clientUserId: appointments.clientUserId, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, args.appointmentId))
			.limit(1)
		const allowed =
			apt &&
			(apt.clientUserId === args.userId ||
				apt.enpUserId === args.userId ||
				(await secretaryCanActForEnp(args.userId, apt.enpUserId)))
		if (!allowed) throw new NotFoundException()

		const intents = await db
			.select({ id: paymentIntents.id, metadata: paymentIntents.metadata })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, args.appointmentId),
					eq(paymentIntents.provider, "external"),
					inArray(paymentIntents.status, ["pending", "processing", "succeeded"]),
					args.intentId ? eq(paymentIntents.id, args.intentId) : undefined
				)
			)
			.orderBy(desc(paymentIntents.updatedAt))
			.limit(5)
		const proofFileObjectId = intents
			.map(i => (i.metadata as { proofFileObjectId?: unknown } | null)?.proofFileObjectId)
			.find((id): id is string => typeof id === "string" && id.length > 0)
		if (!proofFileObjectId) throw new NotFoundException("No proof of payment has been submitted")

		const [row] = await db
			.select()
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, proofFileObjectId),
					eq(fileObjects.purpose, "quote_payment_proof"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!row) throw new NotFoundException()
		const opened = await this.storage.openReadStream(row.bucket as QlegalFileBucket, row.s3Key)
		return { ...opened, contentType: row.mime || opened.contentType }
	}

	async uploadIntakeTemplateForFirmAdmin(args: {
		userId: string
		subOrgId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string }> {
		const mime = args.file.mimetype.toLowerCase()
		const name = args.file.originalname.toLowerCase()
		const isDocx =
			mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
			name.endsWith(".docx")
		if (!isDocx) {
			throw new BadRequestException(
				"Enterprise intake templates must be DOCX files with {{placeholders}} for auto-fill. PDF is not supported on this upload."
			)
		}

		return this.uploadMultipart({
			subOrgId: args.subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "legal_template_upload",
			allowLegalTemplateUpload: true,
		})
	}

	async uploadProfilePhoto(args: {
		userId: string
		role: QlegalSessionContext["role"]
		subOrgIds: string[]
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string; avatarUrl: string }> {
		const subOrgId = await this.resolveProfilePhotoSubOrgId(args)
		const { fileObjectId } = await this.uploadMultipart({
			subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "profile_photo",
		})
		const avatarUrl = profilePhotoUrl(fileObjectId)
		await this.replaceUserProfilePhoto(args.userId, avatarUrl)
		return { fileObjectId, avatarUrl }
	}

	async removeProfilePhoto(userId: string): Promise<void> {
		await this.replaceUserProfilePhoto(userId, null)
	}

	/** Public read for avatars shown to other users (directory, chat, cards). */
	async openProfilePhotoStream(fileId: string) {
		const [row] = await db
			.select()
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, fileId),
					eq(fileObjects.purpose, "profile_photo"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!row) {
			throw new NotFoundException()
		}
		const opened = await this.storage.openReadStream(row.bucket as QlegalFileBucket, row.s3Key)
		const contentType = row.mime?.trim() || opened.contentType
		return { ...opened, contentType }
	}

	/** Public read for firm logos on invite/join pages (no session required). */
	async openOrgLogoStream(fileId: string) {
		const [row] = await db
			.select()
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, fileId),
					eq(fileObjects.purpose, "org_logo"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!row) {
			throw new NotFoundException()
		}
		const opened = await this.storage.openReadStream(row.bucket as QlegalFileBucket, row.s3Key)
		const contentType = row.mime?.trim() || opened.contentType
		return { ...opened, contentType }
	}

	private async replaceUserProfilePhoto(userId: string, nextImage: string | null): Promise<void> {
		const [current] = await db
			.select({ image: users.image })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const now = new Date()
		await db.update(users).set({ image: nextImage, updatedAt: now }).where(eq(users.id, userId))

		const previousId = profilePhotoIdFromUrl(current?.image)
		if (previousId && previousId !== profilePhotoIdFromUrl(nextImage)) {
			await db
				.update(fileObjects)
				.set({ deletedAt: now })
				.where(
					and(
						eq(fileObjects.id, previousId),
						eq(fileObjects.ownerUserId, userId),
						eq(fileObjects.purpose, "profile_photo")
					)
				)
		}
	}

	private async resolveProfilePhotoSubOrgId(args: {
		userId: string
		role: QlegalSessionContext["role"]
		subOrgIds: string[]
	}): Promise<string> {
		if (args.role === "client") return this.ensureClientPersonalSubOrgId(args.userId)
		if (args.role === "admin" || args.role === "super_admin") {
			return this.ensureOwnedPersonalSubOrgId(args.userId)
		}
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, args.userId))
			.limit(1)
		if (enp?.subOrgId) return enp.subOrgId
		const first = args.subOrgIds[0]
		if (first) return first
		return this.ensureOwnedPersonalSubOrgId(args.userId)
	}

	/** Storage-only personal workspace for staff accounts that have no client/ENP profile. */
	private async ensureOwnedPersonalSubOrgId(userId: string): Promise<string> {
		const [existing] = await db
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(
				and(eq(subOrgs.ownerId, userId), eq(subOrgs.kind, "personal"), isNull(subOrgs.deletedAt))
			)
			.limit(1)
		if (existing) return existing.id

		const [user] = await db
			.select({ name: users.name })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const now = new Date()
		const [created] = await db
			.insert(subOrgs)
			.values({
				ownerId: userId,
				name: `${user?.name?.trim() || "User"} documents`,
				kind: "personal",
				createdAt: now,
				updatedAt: now,
			})
			.returning({ id: subOrgs.id })
		if (!created?.id) {
			throw new BadRequestException("Could not create storage for your profile photo")
		}
		return created.id
	}

	private async resolveUploaderSubOrgId(userId: string): Promise<string> {
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (enp?.subOrgId) return enp.subOrgId
		return this.ensureClientPersonalSubOrgId(userId)
	}

	/** Personal workspace for KYC artifacts. Creates a client workspace when none exists yet. */
	async ensureKycOwnerSubOrgId(userId: string): Promise<string> {
		return this.resolveUploaderSubOrgId(userId)
	}

	private async ensureClientPersonalSubOrgId(clientUserId: string): Promise<string> {
		const [client] = await db
			.select({
				subOrgId: clientProfiles.subOrgId,
				firstName: clientProfiles.firstName,
				lastName: clientProfiles.lastName,
			})
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, clientUserId))
			.limit(1)

		if (client?.subOrgId) return client.subOrgId

		const [user] = await db
			.select({ name: users.name })
			.from(users)
			.where(and(eq(users.id, clientUserId), isNull(users.deletedAt)))
			.limit(1)

		const displayName =
			client && `${client.firstName} ${client.lastName}`.trim()
				? `${client.firstName} ${client.lastName}`.trim()
				: (user?.name?.trim() ?? "Client")

		const now = new Date()
		const [subOrg] = await db
			.insert(subOrgs)
			.values({
				ownerId: clientUserId,
				name: `${displayName} documents`,
				kind: "personal",
				createdAt: now,
				updatedAt: now,
			})
			.returning({ id: subOrgs.id })

		if (!subOrg?.id) {
			throw new BadRequestException("Could not create document storage for your account")
		}

		if (client) {
			await db
				.update(clientProfiles)
				.set({ subOrgId: subOrg.id, updatedAt: now })
				.where(eq(clientProfiles.userId, clientUserId))
		} else {
			const { firstName, lastName } = splitClientDisplayName(displayName)
			await db
				.insert(clientProfiles)
				.values({
					userId: clientUserId,
					firstName,
					lastName,
					subOrgId: subOrg.id,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: clientProfiles.userId,
					set: { subOrgId: subOrg.id, updatedAt: now },
				})
		}

		return subOrg.id
	}

	async uploadCommissionOpposition(args: {
		hearingRoomId: string
		userId: string
		file: Express.Multer.File
	}): Promise<{ applicationId: string; fileObjectId: string }> {
		if (!(await isCommissionApplicationsModuleEnabled())) {
			throw new BadRequestException("The Commission Applications module is currently disabled.")
		}
		const [hearing] = await db
			.select({
				applicationId: commissionHearingRooms.applicationId,
				status: commissionHearingRooms.status,
				subOrgId: enpCommissionApplications.subOrgId,
			})
			.from(commissionHearingRooms)
			.innerJoin(
				enpCommissionApplications,
				eq(enpCommissionApplications.id, commissionHearingRooms.applicationId)
			)
			.where(eq(commissionHearingRooms.id, args.hearingRoomId))
			.limit(1)

		if (!hearing) {
			throw new NotFoundException("Hearing not found")
		}
		if (hearing.status === "ended" || hearing.status === "cancelled") {
			throw new BadRequestException("Opposition documents cannot be uploaded for this hearing")
		}

		const uploaded = await this.uploadMultipart({
			subOrgId: hearing.subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "commission_opposition",
		})

		return {
			applicationId: hearing.applicationId,
			fileObjectId: uploaded.fileObjectId,
		}
	}

	/**
	 * Client supporting PDF for a void request. Stored under the notarizing ENP's
	 * sub-org (client stays owner) so both parties can open it via `GET /files/:id`.
	 */
	async uploadVoidRequestAttachment(args: {
		appointmentId: string
		documentFileId: string
		userId: string
		file: Express.Multer.File
	}): Promise<FileUploadResult> {
		const [apt] = await db
			.select({ enpUserId: appointments.enpUserId, status: appointments.status })
			.from(appointments)
			.where(
				and(eq(appointments.id, args.appointmentId), eq(appointments.clientUserId, args.userId))
			)
			.limit(1)
		if (!apt) {
			throw new NotFoundException(
				"Appointment not found or you are not the client for this session"
			)
		}
		if (apt.status !== "ended") {
			throw new BadRequestException(
				"Void requests are available after the notarization session has ended"
			)
		}
		if (!apt.enpUserId) {
			throw new BadRequestException("This appointment has no notary assigned")
		}

		const [docLink] = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, args.appointmentId),
					eq(appointmentDocuments.fileObjectId, args.documentFileId)
				)
			)
			.limit(1)
		if (!docLink) {
			throw new NotFoundException("Document not found for this appointment")
		}

		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, apt.enpUserId))
			.limit(1)
		if (!enp?.subOrgId) {
			throw new BadRequestException("The notary for this session is not available")
		}

		return this.uploadMultipart({
			subOrgId: enp.subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "void_request_attachment",
			storagePersonUserId: apt.enpUserId,
		})
	}

	async getActiveRecordForTenant(fileId: string, subOrgIds: string[]) {
		const [row] = await db
			.select()
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, fileId),
					isNull(fileObjects.deletedAt),
					inArray(fileObjects.subOrgId, subOrgIds)
				)
			)
			.limit(1)

		return row ?? null
	}

	/**
	 * Uploader, the file's job parties (appointment / review / QuickSign ENP, client, secretary),
	 * a firm admin of the file's org, or a platform admin (T-014: not any member of the org).
	 */
	async getActiveRecordForUser(fileId: string, ctx: QlegalSessionContext) {
		const [row] = await db
			.select()
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)

		if (!row) {
			return null
		}
		// RON-201: the principal owns their CTC source copy, but may not read it (preview or
		// download) until the originating ENP certifies and releases the copy.
		if (
			row.ownerUserId === ctx.userId &&
			ctx.userId &&
			(await isCtcSourceCopyLockedForViewer(fileId, ctx.userId))
		) {
			return null
		}
		if (fileTenantScope(ctx).includes(row.subOrgId)) {
			return row
		}
		if (row.ownerUserId === ctx.userId) {
			return row
		}
		// A secretary handles their ENP's own uploads (the ENP's practice files), not the firm's.
		if (
			ctx.role === "secretary" &&
			row.ownerUserId &&
			(await secretaryCanActForEnp(ctx.userId, row.ownerUserId))
		) {
			return row
		}

		// Accounting / ops review ENP-uploaded proof that a client was refunded out-of-band.
		if (
			row.purpose === "postpaid_waive_refund_proof" &&
			(ctx.role === "admin" ||
				ctx.role === "super_admin" ||
				ctx.role === "maxwell" ||
				ctx.role === "accounting")
		) {
			return row
		}

		// T-008: Operations Admin reviews certificates and opens professional documents.
		if (ctx.role === "admin" || ctx.role === "super_admin" || ctx.role === "maxwell") {
			const [enpCert] = await db
				.select({ userId: enpProfiles.userId })
				.from(enpProfiles)
				.where(eq(enpProfiles.certificateFileObjectId, fileId))
				.limit(1)
			if (enpCert) {
				return row
			}
			const [onboardingCert] = await db
				.select({ userId: enpProfiles.userId })
				.from(enpProfiles)
				.where(eq(enpProfiles.commissionCertificateFileObjectId, fileId))
				.limit(1)
			if (onboardingCert) {
				return row
			}
			const [commissionCert] = await db
				.select({ id: enpCommissions.id })
				.from(enpCommissions)
				.where(eq(enpCommissions.certificateFileObjectId, fileId))
				.limit(1)
			if (commissionCert) {
				return row
			}
		}

		const [appointment] = await db
			.select({
				appointmentId: appointmentDocuments.appointmentId,
				clientUserId: appointments.clientUserId,
				enpUserId: appointments.enpUserId,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				kind: appointments.kind,
				clientRecordingRequested: appointments.clientRecordingRequested,
				enpRecordingRequested: appointments.enpRecordingRequested,
			})
			.from(appointmentDocuments)
			.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
			.where(eq(appointmentDocuments.fileObjectId, fileId))
			.limit(1)

		if (appointment) {
			const isEnpParty = appointment.enpUserId === ctx.userId
			const isClientParty = appointment.clientUserId === ctx.userId
			const isParty = isEnpParty || isClientParty
			const isGuest = isParty
				? false
				: await isSessionRoomGuestForAppointment(appointment.appointmentId, ctx.userId)
			const isSecretary =
				!isParty && !isGuest
					? await secretaryCanActForEnp(ctx.userId, appointment.enpUserId)
					: false

			if (row.purpose === "session_recording") {
				const viewerRole = isEnpParty || isSecretary ? "enp" : isClientParty ? "client" : "guest"
				if (
					!canAccessRenSessionRecording({
						sessionMode: appointment.sessionMode,
						appointmentPurpose: appointment.appointmentPurpose,
						kind: appointment.kind,
						viewerRole,
						clientRecordingRequested: appointment.clientRecordingRequested,
						enpRecordingRequested: appointment.enpRecordingRequested,
					})
				) {
					return null
				}
			}

			if (isParty || isGuest || isSecretary) {
				return row
			}
		}

		const [commissionDoc] = await db
			.select({ applicationId: enpCommissionApplicationDocuments.applicationId })
			.from(enpCommissionApplicationDocuments)
			.where(eq(enpCommissionApplicationDocuments.fileObjectId, fileId))
			.limit(1)

		if (commissionDoc) {
			const [application] = await db
				.select({
					applicantUserId: enpCommissionApplications.applicantUserId,
					subOrgId: enpCommissionApplications.subOrgId,
				})
				.from(enpCommissionApplications)
				.where(eq(enpCommissionApplications.id, commissionDoc.applicationId))
				.limit(1)

			if (application) {
				if (application.applicantUserId === ctx.userId) {
					return row
				}
				if (ctx.role === "admin" || ctx.role === "super_admin" || ctx.role === "maxwell") {
					return row
				}
				if (
					ctx.role === "sub_org_admin" &&
					(tenantSubOrgIds(ctx) ?? []).includes(application.subOrgId)
				) {
					return row
				}
			}
		}

		const [reviewLink] = await db
			.select({
				clientUserId: documentReviewRequests.clientUserId,
				enpUserId: documentReviewRequests.enpUserId,
				status: documentReviewRequests.status,
			})
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(eq(documentReviewRequestFiles.fileObjectId, fileId))
			.limit(1)

		if (reviewLink) {
			if (reviewLink.clientUserId === ctx.userId) {
				// RON-201: same CTC source-copy lock for a copy the principal does not own.
				if (await isCtcSourceCopyLockedForViewer(fileId, ctx.userId)) return null
				return row
			}
			if (reviewLink.enpUserId === ctx.userId) {
				return row
			}
			if (reviewLink.enpUserId && (await secretaryCanActForEnp(ctx.userId, reviewLink.enpUserId))) {
				return row
			}
			if (reviewLink.status === "open" && !reviewLink.enpUserId) {
				const [enp] = await db
					.select({ certificateStatus: enpProfiles.certificateStatus })
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, ctx.userId))
					.limit(1)
				if (enp?.certificateStatus === "certified") {
					return row
				}
			}
		}

		const [quicksign] = await db
			.select({ enpUserId: quicksignProjects.enpUserId })
			.from(quicksignProjects)
			.where(
				or(
					eq(quicksignProjects.documentFileObjectId, fileId),
					eq(quicksignProjects.notarizedFileObjectId, fileId)
				)
			)
			.limit(1)
		if (quicksign) {
			if (quicksign.enpUserId === ctx.userId) {
				return row
			}
			if (await secretaryCanActForEnp(ctx.userId, quicksign.enpUserId)) {
				return row
			}
		}

		// T-008 §6.1 (review M3): the conversation's own access rule, so team staff can open a
		// team thread's files and a demoted staff participant cannot (DB role, per request).
		// Reviewer MED: chat only ever grants a QChat upload, in a thread its uploader posted it to;
		// a message naming a notarial, review or recording file grants nothing here.
		const dmHits = await this.threadsWhereUploaderPostedIt(row)
		if (dmHits.length > 0) {
			const platformRole = dmHits.some(hit => hit.kind === "team")
				? await loadPlatformRole(ctx.userId)
				: null
			if (dmHits.some(hit => canAccessConversation({ userId: ctx.userId, platformRole }, hit))) {
				return row
			}
		}

		return null
	}

	/**
	 * T-008: a team-thread attachment opens for whoever may see that team thread now (the
	 * customer, a firm sub_org_admin or secretary included, and current team staff), by
	 * `canAccessConversation` with the current DB role. Only team threads, and (reviewer MED) only
	 * a QChat upload its uploader posted there.
	 */
	async canOpenAsTeamThreadParticipant(fileId: string, userId: string): Promise<boolean> {
		if (!fileId || !userId) return false
		const [file] = await db
			.select({
				id: fileObjects.id,
				ownerUserId: fileObjects.ownerUserId,
				purpose: fileObjects.purpose,
			})
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)
		if (!file) return false
		const posted = await this.threadsWhereUploaderPostedIt(file, { teamOnly: true })
		if (posted.length === 0) return false
		const platformRole = await loadPlatformRole(userId)
		return posted.some(hit => canAccessConversation({ userId, platformRole }, hit))
	}

	/**
	 * Reviewer MED (T-008): the threads through which chat may grant access to a file. Only a
	 * `dm_attachment` upload, and only threads where a message from its own uploader references it
	 * by its exact `/v1/files/<id>` segment (regex-escaped, never a loose LIKE). A notarial, review
	 * or recording file referenced from a message, or someone else's upload, yields nothing.
	 */
	private async threadsWhereUploaderPostedIt(
		file: { id: string; ownerUserId: string | null; purpose: string },
		opts: { teamOnly?: boolean } = {}
	) {
		if (file.purpose !== "dm_attachment" || !file.ownerUserId) return []
		return db
			.select({
				kind: dmConversations.kind,
				lowUserId: dmConversations.lowUserId,
				highUserId: dmConversations.highUserId,
				customerUserId: dmConversations.customerUserId,
				mergedIntoConversationId: dmConversations.mergedIntoConversationId,
			})
			.from(dmMessages)
			.innerJoin(dmConversations, eq(dmConversations.id, dmMessages.conversationId))
			.where(
				and(
					eq(dmMessages.senderUserId, file.ownerUserId),
					sql`${dmMessages.fileUrl} ~ ${dmFileUrlSqlPattern(file.id)}`,
					opts.teamOnly ? eq(dmConversations.kind, "team") : undefined
				)
			)
			.limit(50)
	}

	async userCanAccessFile(fileId: string, ctx: QlegalSessionContext): Promise<boolean> {
		return (await this.getActiveRecordForUser(fileId, ctx)) !== null
	}

	/**
	 * Signed storage URL for a file, or `null` when the caller must stream it instead.
	 *
	 * T-009 M2: a storage key (and so a signed URL) can contain the uploader's name. A non-staff
	 * caller never gets a signed URL for a staff member's file; the controller streams it, and
	 * the response carries no key.
	 */
	async getSignedDownloadUrl(fileId: string, ctx: QlegalSessionContext, expiresSeconds: number) {
		const row = await this.getActiveRecordForUser(fileId, ctx)
		if (!row) {
			throw new NotFoundException()
		}
		if (await this.mustStreamForViewer(row, ctx)) return null
		if (row.purpose === "session_recording") {
			await this.assertSessionRecordingAccessNotExpired(fileId)
		}
		const url = await this.storage.getSignedGetUrl({
			bucket: row.bucket as QlegalFileBucket,
			key: row.s3Key,
			expiresSeconds,
			...signedResponseOverrides(row),
		})
		return { url, expiresInSeconds: expiresSeconds }
	}

	/** T-009 M2: non-staff caller + staff-owned file → stream, never a signed URL or key. */
	private async mustStreamForViewer(
		row: { id: string; ownerUserId: string | null },
		ctx: Pick<QlegalSessionContext, "userId">
	): Promise<boolean> {
		if (!row.ownerUserId || row.ownerUserId === ctx.userId) return false
		const [viewer, owner] = await Promise.all([
			db
				.select({ platformRole: users.platformRole })
				.from(users)
				.where(eq(users.id, ctx.userId))
				.limit(1),
			db
				.select({ platformRole: users.platformRole })
				.from(users)
				.where(eq(users.id, row.ownerUserId))
				.limit(1),
		])
		if (!isStaffPlatformRole(owner[0]?.platformRole)) return false
		if (!isStaffPlatformRole(viewer[0]?.platformRole)) return true
		return this.seesFileAsTeamThreadCustomer(row.id, ctx.userId, viewer[0]?.platformRole)
	}

	/**
	 * T-008 (Ken): a firm `sub_org_admin` or `secretary` is staff by T-009 M1, but in a team thread
	 * they are the customer audience, so a file attached there is streamed to them too. Direct
	 * threads are unchanged.
	 */
	private async seesFileAsTeamThreadCustomer(
		fileId: string,
		userId: string,
		platformRole: (typeof users.$inferSelect)["platformRole"] | null | undefined
	): Promise<boolean> {
		const hits = await db
			.select({
				kind: dmConversations.kind,
				lowUserId: dmConversations.lowUserId,
				highUserId: dmConversations.highUserId,
				customerUserId: dmConversations.customerUserId,
				mergedIntoConversationId: dmConversations.mergedIntoConversationId,
			})
			.from(dmMessages)
			.innerJoin(dmConversations, eq(dmConversations.id, dmMessages.conversationId))
			.where(
				and(
					eq(dmConversations.kind, "team"),
					sql`${dmMessages.fileUrl} ~ ${dmFileUrlSqlPattern(fileId)}`
				)
			)
			.limit(50)
		return hits.some(
			hit =>
				canAccessConversation({ userId, platformRole }, hit) &&
				!isDmStaffAudience(userId, platformRole, hit)
		)
	}

	async getSignedDownloadUrlForTenant(fileId: string, subOrgIds: string[], expiresSeconds: number) {
		const row = await this.getActiveRecordForTenant(fileId, subOrgIds)
		if (!row) {
			throw new NotFoundException()
		}
		const url = await this.storage.getSignedGetUrl({
			bucket: row.bucket as QlegalFileBucket,
			key: row.s3Key,
			expiresSeconds,
			...signedResponseOverrides(row),
		})
		return { url, expiresInSeconds: expiresSeconds }
	}

	/**
	 * T-009 L-d: pass `viewerUserId` from every caller a non-staff user can reach. A staff-owned
	 * file's storage key can carry staff names, so such a viewer gets no signed URL for it
	 * (same rule as `GET /files/:id?variant=signed`). Callers without it are internal or only
	 * sign a file whose owner is pinned to the person it shows (KYC ID images).
	 */
	async getSignedDownloadUrlById(
		fileId: string,
		expiresSeconds: number,
		opts: { viewerUserId?: string } = {}
	) {
		const [row] = await db
			.select()
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)
		if (!row) {
			throw new NotFoundException()
		}
		if (opts.viewerUserId && (await this.mustStreamForViewer(row, { userId: opts.viewerUserId }))) {
			throw new ForbiddenException(STAFF_FILE_NO_SIGNED_URL_MESSAGE)
		}
		const url = await this.storage.getSignedGetUrl({
			bucket: row.bucket as QlegalFileBucket,
			key: row.s3Key,
			expiresSeconds,
			...signedResponseOverrides(row),
		})
		return { url, expiresInSeconds: expiresSeconds }
	}

	async openDownloadStream(fileId: string, ctx: QlegalSessionContext) {
		const row = await this.getActiveRecordForUser(fileId, ctx)
		if (!row) {
			throw new NotFoundException()
		}
		if (row.purpose === "session_recording") {
			await this.assertSessionRecordingAccessNotExpired(fileId)
		}
		const opened = await this.storage.openReadStream(row.bucket as QlegalFileBucket, row.s3Key)
		// T-013: the name a non-inline type is saved under (`Content-Disposition`).
		const fileName = downloadFileName({ s3Key: row.s3Key, mime: row.mime, fileId: row.id })
		if (shouldForceVideoMp4(row)) {
			return { ...opened, contentType: "video/mp4", fileName }
		}
		if (typeof row.mime === "string" && row.mime.trim().length > 0) {
			return { ...opened, contentType: row.mime.trim(), fileName }
		}
		return { ...opened, fileName }
	}

	/** Blocks download/view when the recording's access window has elapsed. */
	private async assertSessionRecordingAccessNotExpired(fileObjectId: string): Promise<void> {
		const [link] = await db
			.select({
				linkedAt: appointmentDocuments.createdAt,
				accessUntil: appointmentDocuments.accessUntil,
			})
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.fileObjectId, fileObjectId))
			.limit(1)
		if (!link) return
		const until = resolveRecordingAccessUntil({
			linkedAt: link.linkedAt,
			accessUntil: link.accessUntil,
		})
		if (until.getTime() < Date.now()) {
			throw new ForbiddenException(
				"This recording's access period has expired. Extend access to download or view it again."
			)
		}
	}

	async openDownloadStreamForTenant(fileId: string, subOrgIds: string[]) {
		const row = await this.getActiveRecordForTenant(fileId, subOrgIds)
		if (!row) {
			throw new NotFoundException()
		}
		return this.storage.openReadStream(row.bucket, row.s3Key)
	}

	/**
	 * `executor` reads the `file_objects` row on the caller's transaction instead of a second pool
	 * connection (QUA-633). The storage read itself never touches the database.
	 */
	async openDownloadStreamById(fileId: string, executor: Pick<typeof db, "select"> = db) {
		const [row] = await executor
			.select()
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)
		if (!row) {
			throw new NotFoundException()
		}
		return this.storage.openReadStream(row.bucket, row.s3Key)
	}

	/**
	 * Clone a review attachment into the ENP sub-org for meeting DocOnChain / session use.
	 */
	async copyReviewAttachmentToMeetingDocument(args: {
		sourceFileId: string
		enpUserId: string
		subOrgId: string
		displayName?: string
	}): Promise<{ fileObjectId: string }> {
		return this.copyReviewAttachmentForEnp({
			...args,
			purpose: "appointment_attachment",
		})
	}

	/**
	 * Clone a review attachment into a new `qs_original` owned by the ENP (for IEN QuickSign queue).
	 */
	async copyReviewAttachmentToQsOriginal(args: {
		sourceFileId: string
		enpUserId: string
		subOrgId: string
		displayName?: string
	}): Promise<{ fileObjectId: string }> {
		return this.copyReviewAttachmentForEnp({
			...args,
			purpose: "qs_original",
		})
	}

	private async copyReviewAttachmentForEnp(args: {
		sourceFileId: string
		enpUserId: string
		subOrgId: string
		displayName?: string
		purpose: Extract<QlegalFilePurpose, "appointment_attachment" | "qs_original">
	}): Promise<{ fileObjectId: string }> {
		const [source] = await db
			.select()
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, args.sourceFileId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!source) {
			throw new BadRequestException("Source review document was not found")
		}

		try {
			return await this.copyStoredObjectForEnp(source, args)
		} catch (error) {
			this.logger.warn(
				`Storage-side copy of ${source.id} failed, falling back to re-upload: ${
					error instanceof Error ? error.message : "unknown"
				}`
			)
		}

		const { stream, contentType } = await this.openDownloadStreamById(args.sourceFileId)
		const ext = source.mime?.includes("pdf") ? ".pdf" : ""
		const tmpPath = join(os.tmpdir(), `enp-copy-${randomUUID()}${ext}`)
		try {
			await pipeline(stream, createWriteStream(tmpPath))
			const fileStats = await stat(tmpPath)
			const originalName = safeOriginalFileName(
				args.displayName?.trim() || basename(source.s3Key) || `document${ext || ".pdf"}`
			)
			const file = {
				path: tmpPath,
				mimetype: contentType || source.mime || "application/pdf",
				size: fileStats.size,
				originalname: originalName,
			} as Express.Multer.File
			return await this.uploadMultipart({
				subOrgId: args.subOrgId,
				userId: args.enpUserId,
				file,
				rawBucket: "qlegal-documents",
				rawPurpose: args.purpose,
			})
		} finally {
			try {
				await unlink(tmpPath)
			} catch {
				/* temp cleanup */
			}
		}
	}

	/**
	 * The source already went through upload validation and compression, so its stored bytes,
	 * sha256 and size are reused as-is instead of downloading and re-uploading through this process.
	 */
	private async copyStoredObjectForEnp(
		source: typeof fileObjects.$inferSelect,
		args: {
			enpUserId: string
			subOrgId: string
			displayName?: string
			purpose: Extract<QlegalFilePurpose, "appointment_attachment" | "qs_original">
		}
	): Promise<{ fileObjectId: string }> {
		const bucket = "qlegal-documents" as const
		const mime = source.mime || "application/pdf"
		assertPurposeForBucket(bucket, args.purpose)
		assertMimeAllowedForBucket(bucket, mime)
		assertMimeAllowedForPurpose(args.purpose, mime)
		assertFileSizeForBucket(bucket, source.sizeBytes)
		assertFileSizeForPurpose(args.purpose, source.sizeBytes)

		const ext = mime.includes("pdf") ? ".pdf" : ""
		const originalName = safeOriginalFileName(
			args.displayName?.trim() || basename(source.s3Key) || `document${ext || ".pdf"}`
		)
		const objectId = randomUUID()
		const labels = await resolveDocumentStorageLabels({
			subOrgId: args.subOrgId,
			preferredUserId: args.enpUserId,
		})
		const s3Key = buildDocumentStorageKey({
			orgName: labels.orgName,
			personName: labels.personName,
			subOrgId: args.subOrgId,
			objectId,
			originalName,
		})

		await this.storage.copyObject({
			sourceBucket: source.bucket,
			sourceKey: source.s3Key,
			bucket,
			key: s3Key,
			subOrgId: args.subOrgId,
			contentType: mime,
		})

		const row = await db.transaction(async tx => {
			const [created] = await tx
				.insert(fileObjects)
				.values({
					id: objectId,
					subOrgId: args.subOrgId,
					ownerUserId: args.enpUserId,
					bucket,
					s3Key,
					mime,
					sizeBytes: source.sizeBytes,
					sha256: source.sha256,
					purpose: args.purpose,
					virusScanStatus: "pending",
				})
				.returning({ id: fileObjects.id })

			await tx.insert(fileScanJobs).values({ fileObjectId: created!.id })
			return created
		})

		return { fileObjectId: row!.id }
	}

	/**
	 * Persist a sealed notarized PDF under the ENP sub-org.
	 *
	 * Pass `tx` to insert `file_objects` and `file_scan_jobs` on the caller's
	 * transaction. A rollback then removes the row. The storage object may
	 * remain with no row, which is not servable. Timestamps are JavaScript
	 * dates. The temp file is removed in `finally`.
	 */
	async uploadNotarizedPdfBuffer(args: {
		subOrgId: string
		ownerUserId: string
		buffer: Buffer
		originalName: string
		/** The caller's open transaction: the labels are read on it and the rows are written on it. */
		tx?: Pick<typeof db, "insert"> & { select?: typeof db.select }
		/**
		 * `appointment_attachment` stores a Certified True Copy source (RON-127): the record's sealed
		 * PDF, byte for byte (no compression), as the review file the ENP certifies.
		 */
		purpose?: "qs_signed" | "appointment_attachment"
	}): Promise<{ fileObjectId: string }> {
		const tmpPath = join(os.tmpdir(), `notarized-${randomUUID()}.pdf`)
		const originalName = safeOriginalFileName(
			args.originalName.endsWith(".pdf") ? args.originalName : `${args.originalName}.pdf`
		)
		const purpose = args.purpose ?? "qs_signed"
		try {
			await writeFile(tmpPath, args.buffer)
			assertMimeAllowedForBucket("qlegal-documents", "application/pdf")
			assertMimeAllowedForPurpose(purpose, "application/pdf")
			assertFileSizeForBucket("qlegal-documents", args.buffer.length)
			assertFileSizeForPurpose(purpose, args.buffer.length)

			const sha256 = await sha256File(tmpPath)
			const objectId = randomUUID()
			const labels = await resolveDocumentStorageLabels({
				subOrgId: args.subOrgId,
				preferredUserId: args.ownerUserId,
				executor: args.tx?.select ? (args.tx as Pick<typeof db, "select">) : undefined,
			})
			const s3Key = buildDocumentStorageKey({
				orgName: labels.orgName,
				personName: labels.personName,
				subOrgId: args.subOrgId,
				objectId,
				originalName,
			})
			await this.storage.putObjectFromFile({
				bucket: "qlegal-documents",
				key: s3Key,
				subOrgId: args.subOrgId,
				filePath: tmpPath,
				contentType: "application/pdf",
			})

			const now = new Date()
			const insertRow = async (writer: Pick<typeof db, "insert">) => {
				const [created] = await writer
					.insert(fileObjects)
					.values({
						id: objectId,
						subOrgId: args.subOrgId,
						ownerUserId: args.ownerUserId,
						bucket: "qlegal-documents",
						s3Key,
						mime: "application/pdf",
						sizeBytes: args.buffer.length,
						sha256,
						purpose,
						virusScanStatus: "pending",
						createdAt: now,
					})
					.returning({ id: fileObjects.id })
				await writer.insert(fileScanJobs).values({
					fileObjectId: created!.id,
					availableAt: now,
					createdAt: now,
					updatedAt: now,
				})
				return created!.id
			}

			const fileObjectId = args.tx
				? await insertRow(args.tx)
				: await db.transaction(transaction => insertRow(transaction))
			return { fileObjectId }
		} finally {
			try {
				await unlink(tmpPath)
			} catch {
				// The temp file is already gone, or the write never created it.
			}
		}
	}

	async uploadKycImageBuffer(args: {
		subOrgId: string
		ownerUserId: string
		buffer: Buffer
		mime: string
		originalName: string
		purpose: "kyc_id" | "kyc_liveness"
	}): Promise<{ fileObjectId: string }> {
		const ext = args.originalName.includes(".")
			? args.originalName.slice(args.originalName.lastIndexOf("."))
			: ".jpg"
		const tmpPath = join(os.tmpdir(), `kyc-${randomUUID()}${ext}`)
		const file = {
			path: tmpPath,
			mimetype: args.mime,
			size: args.buffer.length,
			originalname: safeOriginalFileName(args.originalName),
		} as Express.Multer.File
		await writeFile(tmpPath, args.buffer)
		return this.uploadMultipart({
			subOrgId: args.subOrgId,
			userId: args.ownerUserId,
			file,
			rawBucket: "qlegal-kyc",
			rawPurpose: args.purpose,
		})
	}

	async readStoredFileBuffer(
		fileId: string,
		executor?: Pick<typeof db, "select">
	): Promise<Buffer> {
		const { stream } = await this.openDownloadStreamById(fileId, executor)
		const chunks: Uint8Array[] = []
		for await (const chunk of stream) {
			chunks.push(Buffer.isBuffer(chunk) ? new Uint8Array(chunk) : Buffer.from(String(chunk)))
		}
		return Buffer.concat(chunks)
	}

	async pipeStoredFileToResponse(
		fileId: string,
		res: Response,
		opts?: { download?: boolean; filename?: string }
	): Promise<void> {
		const { stream, contentType, contentLength } = await this.openDownloadStreamById(fileId)
		const filename = opts?.filename ?? "notarized-document.pdf"
		res.setHeader("Content-Type", contentType || "application/pdf")
		if (contentLength > 0) {
			res.setHeader("Content-Length", String(contentLength))
		}
		const disposition = opts?.download ? "attachment" : "inline"
		res.setHeader("Content-Disposition", `${disposition}; filename="${filename.replace(/"/g, "")}"`)
		await finished(stream.pipe(res))
	}

	/**
	 * T-015: drop a sealed or corrected copy this caller just stored when its transaction did not
	 * commit (nothing points at it). Best effort, like the private discard it wraps.
	 */
	async discardOrphanUpload(fileObjectId: string): Promise<void> {
		// T-015 Guard L1: an "orphan" that is in fact a notarized record is never discarded.
		await this.assertNotNotarizedRecord(fileObjectId)
		await this.discardStoredUpload(fileObjectId)
	}

	/**
	 * T-015 §5.3: a notarized record is never deleted. Refuses the original a sealed project was
	 * notarized from, every sealed or corrected package, and the first sealed package.
	 */
	async assertNotNotarizedRecord(fileId: string): Promise<void> {
		const [project] = await db
			.select({ id: quicksignProjects.id })
			.from(quicksignProjects)
			.where(
				or(
					and(
						eq(quicksignProjects.documentFileObjectId, fileId),
						sql`${quicksignProjects.sealedAt} IS NOT NULL`
					),
					eq(quicksignProjects.notarizedFileObjectId, fileId),
					eq(quicksignProjects.originalNotarizedFileObjectId, fileId)
				)
			)
			.limit(1)
		const [access] = project
			? [project]
			: await db
					.select({ id: qsignDocumentAccess.id })
					.from(qsignDocumentAccess)
					.where(eq(qsignDocumentAccess.notarizedFileObjectId, fileId))
					.limit(1)
		const [revision] =
			project || access
				? [project ?? access]
				: await db
						.select({ id: notarizedDocumentRevisions.id })
						.from(notarizedDocumentRevisions)
						.where(eq(notarizedDocumentRevisions.resultFileObjectId, fileId))
						.limit(1)
		if (project || access || revision) {
			throw new ForbiddenException("Notarized records cannot be deleted.")
		}
	}

	/** Remove an unlinked duplicate upload (system-only; no user session). */
	async softDeleteById(fileId: string): Promise<void> {
		await this.assertNotNotarizedRecord(fileId)
		await db
			.update(fileObjects)
			.set({ deletedAt: new Date() })
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
	}

	/**
	 * Guard HIGH (T-008): being able to open a file (as a chat participant, an appointment party,
	 * a secretary…) is not the right to delete it. Only its uploader, a firm admin of the org that
	 * owns it, or a platform admin may (T-014: not any member of that org). Both in-app callers
	 * delete the ENP's own meeting upload or recording (appointments.service.ts), which the ENP owns.
	 */
	async softDelete(fileId: string, ctx: QlegalSessionContext): Promise<void> {
		const row = await this.getActiveRecordForUser(fileId, ctx)
		if (!row) {
			throw new NotFoundException()
		}
		if (row.ownerUserId !== ctx.userId && !fileTenantScope(ctx).includes(row.subOrgId)) {
			throw new ForbiddenException("Only the person who uploaded this file can delete it.")
		}
		await this.assertNotNotarizedRecord(fileId)
		const updated = await db
			.update(fileObjects)
			.set({ deletedAt: new Date() })
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.returning({ id: fileObjects.id })

		if (updated.length === 0) {
			throw new NotFoundException()
		}
	}
}

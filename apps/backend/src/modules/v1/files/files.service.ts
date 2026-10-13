import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common"
import { createHash, randomUUID } from "node:crypto"
import { createReadStream, createWriteStream } from "node:fs"
import { readFile, stat, unlink, writeFile } from "node:fs/promises"
import * as os from "node:os"
import { basename, join } from "node:path"
import { finished, pipeline } from "node:stream/promises"
import { and, desc, eq, inArray, isNull, like, or } from "drizzle-orm"
import type { Express, Response } from "express"

import { canAccessRenSessionRecording } from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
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
	paymentIntents,
	quicksignProjects,
	subOrgs,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { isCommissionApplicationsModuleEnabled } from "@/modules/v1/platform-modules/lib/commission-applications-module"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import { isSessionRoomGuestForAppointment } from "@/modules/v1/sessions/lib/is-session-room-guest"
import {
	assertSameFirmOrIndependent,
	enpMayTakeOpenUpload,
	firmSubOrgIdForClientUser,
} from "@/modules/v1/sub-orgs/lib/firm-scope"

import { type AiCompressionReport } from "./ai-compression-agent"
import { AiCompressionAgentService } from "./ai-compression-agent.service"
import { buildDocumentStorageKey, safeOriginalFileName } from "./document-storage-key"
import {
	assertFileSizeForBucket,
	assertFileSizeForPurpose,
	assertMimeAllowedForBucket,
	assertMimeAllowedForPurpose,
	assertPurposeForBucket,
	DM_ATTACHMENT_MAX_BYTES,
	type QlegalFileBucket,
	type QlegalFilePurpose,
} from "./file-buckets"
import { FILE_STORAGE_ADAPTER, type FileStorageAdapter } from "./file-storage.adapter"
import { combinePdfPages, UnreadablePdfPageError } from "./lib/combine-pdf-pages"
import { shouldOptimizeForSigning } from "./lib/should-optimize-for-signing"
import { resolveDocumentStorageLabels } from "./resolve-document-storage-labels"

/**
 * What the converter is asked to turn into a PDF.
 *
 * **Photographs belong here as much as Word documents do.** FR-DOC-02's first upload route
 * is "photograph paper pages", and the picker offers it first — but a photograph arrived as
 * a JPEG and stayed one, and `createProjectUuidFromPdfFile` refuses anything that is not a
 * PDF with "Signing requires a PDF". So the app's most prominent way to bring in a document
 * produced a document that could not be notarised.
 *
 * The image formats are exactly those Gotenberg's LibreOffice route accepts. `image/heic`
 * and `image/heif` are deliberately absent — LibreOffice cannot read them, so listing them
 * would swap a stored HEIC for a failed conversion and the same stored HEIC. iOS's picker
 * re-encodes to JPEG on the way out, so the camera path does not produce them; a HEIC
 * arriving from the file picker is refused by `assertConvertibleImage` below.
 */
const CONVERTIBLE_MIMES = new Set<string>([
	"application/msword",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"image/jpeg",
	"image/png",
	"image/tiff",
	"image/bmp",
	"image/gif",
])

/** A conversion that has not answered by now is not going to save this upload. */
const CONVERT_TIMEOUT_MS = 30_000

/** Gotenberg's own default. Legibility is a legal requirement, so this is not tuned down. */
const COMPRESS_IMAGE_QUALITY = 80

/** Longer than the Word conversion: a 40MB scan is a lot of images to re-encode. */
const COMPRESS_TIMEOUT_MS = 120_000

/** The most pages one combined document may be built from: `bookingDocuments` is 1..20. */
export const COMBINE_MAX_PAGES = 20

export type CombinedUploadResult = FileUploadResult & {
	/** The page files it was built from, in order (MUL-2). */
	sourceFileObjectIds: string[]
}

export type FileUploadResult = {
	fileObjectId: string
	/** The mime actually stored, after conversion and compression (`WN-222`). */
	mimeType: string
	compression?: AiCompressionReport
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
const PURPOSES = [
	"kyc_id",
	"kyc_liveness",
	"kyc_national_id",
	"qs_original",
	"qs_signed",
	"ai_analysis",
	"session_recording",
	"generated_certificate",
	"registry_pdf",
	"appointment_attachment",
	"commission_application",
	"commission_opposition",
	"compliance_export",
	"dm_attachment",
	"legal_template_upload",
	"org_logo",
	"void_request_attachment",
	"enp_commission_certificate",
	"profile_photo",
	"quote_payment_proof",
	"qredit_purchase_proof",
] as const
const PURPOSE_SET = new Set<string>(PURPOSES)

/** Same-origin path stored on `users.image`; the web edge routes `/api` to Nest. */
export function profilePhotoUrl(fileObjectId: string): string {
	return `/api/v1/profile-photos/${fileObjectId}`
}

const PROFILE_PHOTO_URL_PATTERN = /\/v1\/profile-photos\/([0-9a-f-]{36})(?:[/?#]|$)/i

function profilePhotoIdFromUrl(url: string | null | undefined): string | null {
	if (!url) return null
	return PROFILE_PHOTO_URL_PATTERN.exec(url)?.[1] ?? null
}

function parseBucket(v: unknown): QlegalFileBucket {
	if (typeof v !== "string" || !BUCKET_SET.has(v)) {
		throw new BadRequestException("Invalid bucket")
	}
	return v as QlegalFileBucket
}

function parsePurpose(v: unknown): QlegalFilePurpose {
	if (typeof v !== "string" || !PURPOSE_SET.has(v)) {
		throw new BadRequestException("Invalid purpose")
	}
	return v as QlegalFilePurpose
}

function shouldForceVideoMp4(row: { purpose: string | null; mime: string | null }): boolean {
	if (row.purpose === "session_recording") return true
	const mime = typeof row.mime === "string" ? row.mime.trim().toLowerCase() : ""
	return mime.startsWith("video/")
}

@Injectable()
export class FilesService {
	private readonly log = new Logger(FilesService.name)

	constructor(
		@Inject(FILE_STORAGE_ADAPTER)
		private readonly storage: FileStorageAdapter,
		private readonly compressionAgent: AiCompressionAgentService
	) {}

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
		assertMimeAllowedForBucket(bucket, args.file.mimetype)
		assertMimeAllowedForPurpose(purpose, args.file.mimetype)

		// **Compressed before it is measured, not after it is refused.**
		// A 40MB phone-camera scan of a four-page deed is the ordinary oversized upload —
		// the size comes from how it was captured, not from what it says — and rejecting it
		// asks a notary to do image processing the platform can do itself. Runs ahead of the
		// size assertions on purpose: compressing after the refusal would be pointless, and
		// refusing a document we could have saved is the failure this exists to prevent.
		const file = await this.compressedForSigning(args.file, purpose)

		assertFileSizeForBucket(bucket, file.size)
		assertFileSizeForPurpose(purpose, file.size)

		// The compression agent runs on what the converter produced, not on what arrived: a
		// photograph is a PDF by now, and compressing the JPEG we already replaced would
		// measure and store the wrong file.
		let uploadPath = file.path
		let uploadMime = file.mimetype
		let uploadSize = file.size
		let uploadOriginalName = file.originalname
		let compressionReport: AiCompressionReport | undefined
		let compressedTempPath: string | undefined

		const compression = await this.compressionAgent.optimizeUpload({
			filePath: file.path,
			mime: file.mimetype,
			originalName: file.originalname,
			originalSizeBytes: file.size,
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
		const objectId = randomUUID()
		const labels = await resolveDocumentStorageLabels({
			subOrgId: args.subOrgId,
			preferredUserId: args.storagePersonUserId ?? args.userId,
		})
		const s3Key = buildDocumentStorageKey({
			orgName: labels.orgName,
			personName: labels.personName,
			subOrgId: args.subOrgId,
			objectId,
			originalName: uploadOriginalName,
		})

		try {
			if (compression?.status === "applied") {
				try {
					await this.storage.putObjectFromFile({
						bucket,
						key: `${s3Key}.original`,
						subOrgId: args.subOrgId,
						filePath: args.file.path,
						contentType: args.file.mimetype,
					})
				} catch (error) {
					this.log.warn(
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
				return created
			})

			// **The stored mime, not the declared one** (`WN-222`). By this point
			// `asPdfIfConvertible` and the compression agent have both run, so a `.docx` that
			// converted reports `application/pdf` and one that did not reports the Word type it
			// still is. That difference is the only thing that lets a client say which file the
			// notary will actually open, and it is the fact the mobile upload card now shows.
			return {
				fileObjectId: row!.id,
				mimeType: uploadMime,
				...(compressionReport ? { compression: compressionReport } : {}),
			}
		} finally {
			try {
				await unlink(file.path)
			} catch {
				// temp file may already be removed
			}
			await this.compressionAgent.cleanupOutput(compressedTempPath)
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
	}): Promise<FileUploadResult> {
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

		await assertSameFirmOrIndependent(args.userId, args.notaryUserId)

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
		await assertSameFirmOrIndependent(args.clientUserId, args.notaryUserId)
		return this.uploadAppointmentAttachmentForNotary({
			notaryUserId: args.notaryUserId,
			userId: args.clientUserId,
			file: args.file,
		})
	}

	/**
	 * Principal open-pool upload: stores under the client's personal sub-org so any
	 * certified ENP can view after the request is posted (via document-review access).
	 *
	 * **A firm client's document lands in the firm, and is no longer refused** (`WN-223`).
	 * This threw `FIRM_OPEN_POOL_MESSAGE` at every firm client, which made the whole mobile
	 * document step a dead end for them: the wizard has no notary picker, so the only upload
	 * route it can take is this one. The refusal was also in the wrong place. Storing a file
	 * exposes it to nobody — what decides who may see a document is the review request built
	 * from it, and `DocumentReviewRequestsService` scopes the pool by firm at every point
	 * that matters (listing, opening, claiming, notifying). Keeping the file in the firm's
	 * sub-org is what makes that scoping true of the bytes as well as the row.
	 */
	async uploadOpenDocumentForClient(args: {
		userId: string
		activeContext?: "personal" | "firm" | null
		file: Express.Multer.File
	}): Promise<FileUploadResult> {
		this.assertConvertibleImage(args.file)
		const firmSubOrgId = await firmSubOrgIdForClientUser(args.userId)
		const subOrgId = firmSubOrgId ?? (await this.ensureClientPersonalSubOrgId(args.userId))
		return this.uploadMultipart({
			subOrgId,
			userId: args.userId,
			file: await this.asPdfIfConvertible(args.file),
			rawBucket: "qlegal-documents",
			rawPurpose: "appointment_attachment",
		})
	}

	/**
	 * Combines a client's photographed pages into one stored PDF (MUL-2).
	 *
	 * **A photographed document is one instrument.** The phone sends each captured page as
	 * its own upload, and every page used to become its own `appointmentDocuments` row: its
	 * own QuickSign project, plot, signature round and fee. A two-page deed was booked and
	 * billed as two notarisations. The pages are joined here, on the server, because the
	 * client must not assemble a PDF it will later be asked to attest to.
	 *
	 * Only the caller's own, live, PDF uploads, in the order given: each page has already
	 * been through `asPdfIfConvertible` on its own upload, so a photograph arrives here as a
	 * one-page PDF. The result goes back through `uploadOpenDocumentForClient`, so it is
	 * compressed, stored and scanned exactly like any other upload. The source pages are
	 * kept, and named in the answer and the log; `file_objects` has no column for them.
	 */
	async combineOpenDocumentPagesForClient(args: {
		userId: string
		activeContext?: "personal" | "firm" | null
		fileObjectIds: string[]
		title?: string | null
	}): Promise<CombinedUploadResult> {
		const ids = args.fileObjectIds
		if (ids.length < 2 || ids.length > COMBINE_MAX_PAGES) {
			throw new BadRequestException(
				`A document can be combined from 2 to ${COMBINE_MAX_PAGES} pages.`
			)
		}
		if (new Set(ids).size !== ids.length) {
			throw new BadRequestException("Each page can be used once.")
		}

		const rows = await db
			.select()
			.from(fileObjects)
			.where(and(inArray(fileObjects.id, ids), isNull(fileObjects.deletedAt)))
		const byId = new Map(rows.map(row => [row.id, row]))
		for (const id of ids) {
			const row = byId.get(id)
			// One sentence for missing and for someone else's: which of the two it was is not
			// the caller's to learn.
			if (!row || row.ownerUserId !== args.userId) {
				throw new NotFoundException("One of the pages could not be found.")
			}
			if (row.mime !== "application/pdf") {
				throw new BadRequestException("Every page must be stored as a PDF before combining.")
			}
			if (row.virusScanStatus === "infected") {
				throw new BadRequestException("One of the pages failed the security scan.")
			}
		}

		const sources: Uint8Array[] = []
		for (const id of ids) sources.push(await this.readStoredFileBuffer(id))
		let bytes: Uint8Array
		try {
			bytes = await combinePdfPages(sources)
		} catch (error: unknown) {
			if (error instanceof UnreadablePdfPageError) {
				throw new BadRequestException(`Page ${error.index + 1} could not be read as a PDF.`)
			}
			throw error
		}

		const name = (args.title ?? "").trim() || "Document"
		const tmpPath = join(os.tmpdir(), `combined-${randomUUID()}.pdf`)
		await writeFile(tmpPath, bytes)
		const file = {
			fieldname: "file",
			originalname: `${safeOriginalFileName(name)}.pdf`,
			encoding: "7bit",
			mimetype: "application/pdf",
			size: bytes.length,
			destination: os.tmpdir(),
			filename: basename(tmpPath),
			path: tmpPath,
		} as Express.Multer.File

		const stored = await this.uploadOpenDocumentForClient({
			userId: args.userId,
			activeContext: args.activeContext,
			file,
		})
		this.log.log(`Combined ${ids.length} pages into ${stored.fileObjectId}: ${ids.join(", ")}`)
		return { ...stored, sourceFileObjectIds: ids }
	}

	/**
	 * Shrinks an oversized scan before it is measured, stored or signed.
	 *
	 * **The size of a notarial PDF says how it was captured, not what it contains.** A
	 * twelve-page deed exported from Word is under 2MB; the same deed photographed with a
	 * phone is 40MB. DocuSign refuses documents over 25MB, so the second one could never be
	 * notarised — and the platform accepted it anyway and only said so at `createEnvelope`,
	 * mid-session, as a bare `413`.
	 *
	 * Downsampling the images fixes the actual problem rather than the symptom. Chunked
	 * upload would get the same 40MB past DocuSign and leave it 40MB everywhere else: in
	 * the mobile signing WebView over cellular data, in storage forever, on the client's
	 * device.
	 *
	 * **Before signing, never after.** The instrument the parties sign must be the one that
	 * gets sealed, so re-encoding a signed document would be tampering. Here the document
	 * has not been signed, plotted or stamped — it has only just arrived.
	 *
	 * Best-effort in both directions: a converter that is absent, down or unhelpful leaves
	 * the original untouched, and the size guard behind this still refuses what cannot be
	 * signed. The result is used **only when it is actually smaller** — an already-optimised
	 * or text-only PDF can come back larger, and storing a worse file to run a compressor is
	 * the opposite of the point.
	 */
	private async compressedForSigning(
		file: Express.Multer.File,
		purpose: QlegalFilePurpose
	): Promise<Express.Multer.File> {
		if (
			!shouldOptimizeForSigning({
				purpose,
				mimetype: file.mimetype,
				sizeBytes: file.size,
			})
		) {
			return file
		}

		// Same `process.env` read as `asPdfIfConvertible`, and for the same reason — see its note.
		const converter = process.env["DOCUMENT_CONVERTER_URL"]
		if (!converter) {
			this.log.warn(
				`Storing a ${Math.round(file.size / (1024 * 1024))}MB document uncompressed: ` +
					`DOCUMENT_CONVERTER_URL is not set`
			)
			return file
		}

		try {
			const source = await readFile(file.path)
			const started = Date.now()
			const form = new FormData()
			form.append(
				"files",
				new Blob([new Uint8Array(source)], { type: "application/pdf" }),
				file.originalname
			)
			// 1-100. 80 is Gotenberg's own default and the point where scanned text stops
			// visibly degrading — legibility is a legal requirement of the record, not a
			// preference, so this is deliberately not tuned for maximum shrinkage.
			form.append("imageQuality", String(COMPRESS_IMAGE_QUALITY))

			const response = await fetch(`${converter.replace(/\/$/, "")}/forms/pdfengines/optimize`, {
				method: "POST",
				body: form,
				signal: AbortSignal.timeout(COMPRESS_TIMEOUT_MS),
			})
			if (!response.ok) throw new Error(`converter answered ${response.status}`)

			const optimised = Buffer.from(await response.arrayBuffer())
			if (optimised.length === 0) throw new Error("converter returned an empty document")
			if (optimised.length >= source.length) {
				this.log.log(
					`Kept the original ${source.length}B document: optimising returned ` +
						`${optimised.length}B`
				)
				return file
			}

			const tmpPath = join(os.tmpdir(), `optimised-${randomUUID()}.pdf`)
			await writeFile(tmpPath, optimised)
			// `uploadMultipart` unlinks the path it is handed, so the original is removed
			// here or it accumulates in the temp directory — the rule `asPdfIfConvertible` follows.
			await unlink(file.path).catch(() => undefined)
			this.log.log(
				`Optimised document in ${Date.now() - started}ms ` +
					`(${source.length} -> ${optimised.length} bytes)`
			)
			return { ...file, path: tmpPath, size: optimised.length } as Express.Multer.File
		} catch (error: unknown) {
			// Stored as-is. The size guard decides whether it may proceed, and it will say
			// so in words the ENP can act on.
			this.log.warn(
				`Storing the document uncompressed: ` +
					`${error instanceof Error ? error.message : String(error)}`
			)
			return file
		}
	}

	/**
	 * Converts an uploaded document to PDF before it is stored (`WN-172`, `WN-173`).
	 *
	 * **Parity, in the one place both clients pass through.** The browser converts before
	 * uploading — `apps/web/features/appointments/lib/convert-file-to-pdf.ts` — and the
	 * mobile client sends what it was given, so the same document was stored as a PDF from
	 * one client and a `.docx` from the other. The single-shot route and the resumable
	 * route's `complete()` both land here and nothing else calls this method, so one
	 * conversion covers both clients and cannot drift apart again.
	 *
	 * **LibreOffice, not a text extractor, and that is the whole point** (`WN-173`). The
	 * first attempt reused `convertDocxBufferToPdfWithPdfLib`, which is
	 * `mammoth.extractRawText` redrawn as plain Times Roman: it discards bold, headings,
	 * tables, images, signature blocks and every scrap of layout. For a notarisation product
	 * that is not a conversion, it is a summary — a deed rendered as unformatted text is not
	 * the deed. LibreOffice renders the document as written, and reads the legacy `.doc`
	 * that `mammoth` cannot open, which is the format clients actually arrive with.
	 *
	 * **Unconfigured means store the original, never flatten it.** Without a converter the
	 * file is passed through untouched and the bucket rules decide: `.docx` is accepted,
	 * `.doc` is refused with advice. Both are honest. A lossy fallback would be the worst of
	 * the three, because it succeeds.
	 *
	 * **A failed conversion also stores the original.** A document reaching the notary as a
	 * `.docx` or a photograph beats refusing a file that is perfectly valid — and if it is a
	 * `.doc`, the bucket refuses it with the same advice the client already gives.
	 *
	 * **Photographs go through the same door.** FR-DOC-02's first upload route is "photograph
	 * paper pages" and the picker offers it first, but the image stayed an image and signing
	 * refuses anything that is not a PDF — so the most prominent way into the app produced a
	 * document that could not be notarised.
	 */
	/**
	 * Refuses an image this pipeline can never turn into a PDF, at the moment it is offered.
	 *
	 * **The alternative is a failure three screens later.** An unconvertible image uploads
	 * cleanly, sits in the list looking like a document, and only fails when signing starts
	 * — `createProjectUuidFromPdfFile` refuses anything that is not a PDF. By then the user
	 * is in a session with a notary waiting, and the thing to fix is back at the picker.
	 *
	 * **Only formats that will never convert.** A `jpeg` that is still a `jpeg` means the
	 * converter was down, which is transient and already has an answer: store the original
	 * and say so. A `heic` will not convert on the next attempt either, so retrying is not
	 * the advice to give.
	 */
	private assertConvertibleImage(file: Express.Multer.File): void {
		const mime = file.mimetype.toLowerCase()
		if (!mime.startsWith("image/")) return
		if (CONVERTIBLE_MIMES.has(mime)) return

		// Named, because "unsupported file type" sends the user back to guess which part of
		// the file was wrong.
		const format = mime.slice("image/".length).toUpperCase()
		throw new BadRequestException(
			`${format} photos can't be turned into a document. ` +
				`Use "Take a photo" to capture it with the app, ` +
				`or save it as a JPEG or PNG and try again.`
		)
	}

	private async asPdfIfConvertible(file: Express.Multer.File): Promise<Express.Multer.File> {
		if (!CONVERTIBLE_MIMES.has(file.mimetype.toLowerCase())) return file

		// **Read from `process.env`, not from `env`** — and that is not laziness. The
		// validated config is `@t3-oss/env-core`, which ships ESM only; importing it here
		// pulls it into this module's chain and Jest cannot parse it, taking
		// `files.service.spec` down with it. The schema in `env.config.ts` still declares
		// and validates this variable at boot, so a malformed URL fails fast; this is the
		// same value, read where a unit test can still reach the file.
		const converter = process.env["DOCUMENT_CONVERTER_URL"]
		if (!converter) {
			this.log.log(`Storing ${file.mimetype} unconverted: DOCUMENT_CONVERTER_URL is not set`)
		}
		if (!converter) return file

		try {
			const source = await readFile(file.path)
			const started = Date.now()
			const form = new FormData()
			form.append(
				"files",
				new Blob([new Uint8Array(source)], { type: file.mimetype }),
				file.originalname
			)
			const response = await fetch(`${converter.replace(/\/$/, "")}/forms/libreoffice/convert`, {
				method: "POST",
				body: form,
				signal: AbortSignal.timeout(CONVERT_TIMEOUT_MS),
			})
			if (!response.ok) throw new Error(`converter answered ${response.status}`)

			const pdf = Buffer.from(await response.arrayBuffer())
			if (pdf.length === 0) throw new Error("converter returned an empty document")

			const tmpPath = join(os.tmpdir(), `converted-${randomUUID()}.pdf`)
			await writeFile(tmpPath, pdf)
			// `uploadMultipart` unlinks the path it is given, which is now the PDF — so the
			// source is removed here or it accumulates in the temp directory.
			await unlink(file.path).catch(() => undefined)
			// **Says so, both ways** (`WN-177`). A conversion that succeeds silently and one
			// that fails silently look identical from outside, and "why is the notary
			// looking at a .docx?" is then a question with no answer anywhere. The mime is
			// the one fact that settles it.
			this.log.log(
				`Converted ${file.mimetype} to application/pdf in ${Date.now() - started}ms ` +
					`(${source.length} -> ${pdf.length} bytes)`
			)
			return {
				...file,
				path: tmpPath,
				mimetype: "application/pdf",
				size: pdf.length,
				// Any convertible extension, not just Word's: a photograph called
				// `IMG_0421.jpg` must not be stored as `IMG_0421.jpg.pdf`.
				originalname: file.originalname.replace(/\.(docx?|jpe?g|png|tiff?|bmp|gif)$/i, "") + ".pdf",
			} as Express.Multer.File
		} catch (error: unknown) {
			// Still stored, still not fatal — but no longer invisible.
			this.log.warn(
				`Storing ${file.mimetype} unconverted: ` +
					`${error instanceof Error ? error.message : String(error)}`
			)
			return file
		}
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
				lowUserId: dmConversations.lowUserId,
				highUserId: dmConversations.highUserId,
			})
			.from(dmConversations)
			.where(eq(dmConversations.id, args.conversationId))
			.limit(1)
		if (!conv) {
			throw new BadRequestException("Conversation not found")
		}
		if (conv.lowUserId !== args.userId && conv.highUserId !== args.userId) {
			throw new BadRequestException("You are not a participant in this conversation")
		}
		if (args.file.size > DM_ATTACHMENT_MAX_BYTES) {
			throw new BadRequestException(
				`Attachment must be ${Math.floor(DM_ATTACHMENT_MAX_BYTES / (1024 * 1024))}MB or smaller`
			)
		}

		const subOrgId = await this.resolveUploaderSubOrgId(args.userId)
		return this.uploadMultipart({
			subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "dm_attachment",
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

	/** Onboarding applicant uploads their commission status certificate for admin review. */
	async uploadEnpCommissionCertificate(args: {
		userId: string
		file: Express.Multer.File
	}): Promise<{ fileObjectId: string; status: "pending" }> {
		const [enp] = await db
			.select({
				subOrgId: enpProfiles.subOrgId,
				courseCompletedAt: enpProfiles.courseCompletedAt,
				status: enpProfiles.commissionCertificateStatus,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, args.userId))
			.limit(1)

		if (!enp?.subOrgId) {
			throw new BadRequestException("Start the ENP application before uploading a certificate")
		}
		if (enp.courseCompletedAt || enp.status === "approved") {
			throw new BadRequestException("Your ENP application is already approved")
		}

		const { fileObjectId } = await this.uploadMultipart({
			subOrgId: enp.subOrgId,
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "enp_commission_certificate",
		})

		await db
			.update(enpProfiles)
			.set({
				commissionCertificateFileObjectId: fileObjectId,
				commissionCertificateStatus: "pending",
				commissionCertificateSubmittedAt: new Date(),
				commissionCertificateReviewedAt: null,
				commissionCertificateReviewedByUserId: null,
				commissionCertificateRejectionReason: null,
				updatedAt: new Date(),
			})
			.where(eq(enpProfiles.userId, args.userId))

		return { fileObjectId, status: "pending" }
	}

	/** Client's proof of a direct (GCash, Maya, bank) quote payment; stored in their own workspace. */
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
		if (apt.status !== "quote_sent" || apt.quotePaymentChannel !== "external") {
			throw new BadRequestException("This quote does not accept proof of payment")
		}

		const { fileObjectId } = await this.uploadMultipart({
			subOrgId: await this.resolveUploaderSubOrgId(args.userId),
			userId: args.userId,
			file: args.file,
			rawBucket: "qlegal-documents",
			rawPurpose: "quote_payment_proof",
		})
		return { fileObjectId }
	}

	/** ENP's proof of a bank transfer to Quanby for a Qredit purchase awaiting proof. */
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
		if (
			intent.purpose !== "token_purchase" ||
			intent.provider !== "external" ||
			intent.status !== "pending"
		) {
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

	/** Streams the client's proof for a direct-to-ENP quote payment (client, ENP, or ENP secretary). */
	async openQuotePaymentProofStream(args: { userId: string; appointmentId: string }) {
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
			.select({ metadata: paymentIntents.metadata })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, args.appointmentId),
					eq(paymentIntents.provider, "external"),
					inArray(paymentIntents.status, ["pending", "processing", "succeeded"])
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

	/** Sub-org member, file owner, or appointment ENP/client linked to this file. */
	async getActiveRecordForUser(fileId: string, ctx: QlegalSessionContext) {
		const [row] = await db
			.select()
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)

		if (!row) {
			return null
		}
		if (ctx.subOrgIds.includes(row.subOrgId)) {
			return row
		}
		if (row.ownerUserId === ctx.userId) {
			return row
		}

		if (ctx.role === "admin" || ctx.role === "super_admin") {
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
				if (ctx.role === "admin" || ctx.role === "super_admin") {
					return row
				}
				if (ctx.role === "sub_org_admin" && ctx.subOrgIds.includes(application.subOrgId)) {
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
				// **Certified is not enough; the pool has to match** (`WN-223`). An unclaimed
				// upload from a firm's client belongs to that firm, and this branch handed its
				// bytes to every certified ENP on the platform — a wider door than the request
				// row itself, which `claim` and `assertAccessOrOpenPool` already scope.
				if (
					enp?.certificateStatus === "certified" &&
					(await enpMayTakeOpenUpload(reviewLink.clientUserId, ctx.userId))
				) {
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

		const [dmHit] = await db
			.select({ id: dmMessages.id })
			.from(dmMessages)
			.innerJoin(dmConversations, eq(dmConversations.id, dmMessages.conversationId))
			.where(
				and(
					like(dmMessages.fileUrl, `%/v1/files/${fileId}%`),
					or(eq(dmConversations.lowUserId, ctx.userId), eq(dmConversations.highUserId, ctx.userId))
				)
			)
			.limit(1)
		if (dmHit) {
			return row
		}

		return null
	}

	async userCanAccessFile(fileId: string, ctx: QlegalSessionContext): Promise<boolean> {
		return (await this.getActiveRecordForUser(fileId, ctx)) !== null
	}

	async getSignedDownloadUrl(fileId: string, ctx: QlegalSessionContext, expiresSeconds: number) {
		const row = await this.getActiveRecordForUser(fileId, ctx)
		if (!row) {
			throw new NotFoundException()
		}
		const url = await this.storage.getSignedGetUrl({
			bucket: row.bucket as QlegalFileBucket,
			key: row.s3Key,
			expiresSeconds,
			...(shouldForceVideoMp4(row) ? { responseContentType: "video/mp4" } : {}),
		})
		return { url, expiresInSeconds: expiresSeconds }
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
			...(shouldForceVideoMp4(row) ? { responseContentType: "video/mp4" } : {}),
		})
		return { url, expiresInSeconds: expiresSeconds }
	}

	async getSignedDownloadUrlById(fileId: string, expiresSeconds: number) {
		const [row] = await db
			.select()
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)
		if (!row) {
			throw new NotFoundException()
		}
		const url = await this.storage.getSignedGetUrl({
			bucket: row.bucket as QlegalFileBucket,
			key: row.s3Key,
			expiresSeconds,
			...(shouldForceVideoMp4(row) ? { responseContentType: "video/mp4" } : {}),
		})
		return { url, expiresInSeconds: expiresSeconds }
	}

	async openDownloadStream(fileId: string, ctx: QlegalSessionContext) {
		const row = await this.getActiveRecordForUser(fileId, ctx)
		if (!row) {
			throw new NotFoundException()
		}
		const opened = await this.storage.openReadStream(row.bucket as QlegalFileBucket, row.s3Key)
		if (shouldForceVideoMp4(row)) {
			return { ...opened, contentType: "video/mp4" }
		}
		if (typeof row.mime === "string" && row.mime.trim().length > 0) {
			return { ...opened, contentType: row.mime.trim() }
		}
		return opened
	}

	async openDownloadStreamForTenant(fileId: string, subOrgIds: string[]) {
		const row = await this.getActiveRecordForTenant(fileId, subOrgIds)
		if (!row) {
			throw new NotFoundException()
		}
		return this.storage.openReadStream(row.bucket, row.s3Key)
	}

	async openDownloadStreamById(fileId: string) {
		const [row] = await db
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
			this.log.warn(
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

	/** Persist a sealed notarized PDF (from DocOnChain) under the ENP sub-org. */
	async uploadNotarizedPdfBuffer(args: {
		subOrgId: string
		ownerUserId: string
		buffer: Buffer
		originalName: string
	}): Promise<{ fileObjectId: string }> {
		const tmpPath = join(os.tmpdir(), `notarized-${randomUUID()}.pdf`)
		const file = {
			path: tmpPath,
			mimetype: "application/pdf",
			size: args.buffer.length,
			originalname: safeOriginalFileName(
				args.originalName.endsWith(".pdf") ? args.originalName : `${args.originalName}.pdf`
			),
		} as Express.Multer.File
		await writeFile(tmpPath, args.buffer)
		return this.uploadMultipart({
			subOrgId: args.subOrgId,
			userId: args.ownerUserId,
			file,
			rawBucket: "qlegal-documents",
			rawPurpose: "qs_signed",
		})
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

	async readStoredFileBuffer(fileId: string): Promise<Buffer> {
		const { stream } = await this.openDownloadStreamById(fileId)
		const chunks: Buffer[] = []
		for await (const chunk of stream) {
			chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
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

	/** Remove an unlinked duplicate upload (system-only; no user session). */
	async softDeleteById(fileId: string): Promise<void> {
		await db
			.update(fileObjects)
			.set({ deletedAt: new Date() })
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
	}

	async softDelete(fileId: string, ctx: QlegalSessionContext): Promise<void> {
		const row = await this.getActiveRecordForUser(fileId, ctx)
		if (!row) {
			throw new NotFoundException()
		}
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

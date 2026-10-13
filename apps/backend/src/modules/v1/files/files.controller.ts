import {
	BadRequestException,
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	Param,
	Patch,
	Post,
	Req,
	Res,
	UploadedFile,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import { FileInterceptor } from "@nestjs/platform-express"
import { randomUUID } from "node:crypto"
import * as os from "node:os"
import * as path from "node:path"
import type { Express, Request, Response } from "express"
import { diskStorage } from "multer"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { SessionContextInterceptor } from "@/common/session/session-context.interceptor"
import { env } from "@/config/env.config"
import { AuditEvent } from "@/shared/decorators/audit-event.decorator"
import { Roles } from "@/shared/decorators/roles.decorator"
import { TenantSubOrgFromInput } from "@/shared/decorators/tenant-sub-org.decorator"
import { FileObjectTenancyGuard } from "@/shared/guards/file-object-tenancy.guard"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"
import { TenancyGuard } from "@/shared/guards/tenancy.guard"

import { SESSION_RECORDING_MAX_BYTES } from "./file-buckets"
import { FilesService, type CombinedUploadResult, type FileUploadResult } from "./files.service"
import { ResumableUploadsService } from "./resumable-uploads.service"

const uploadLimitsBytes = SESSION_RECORDING_MAX_BYTES

const multerOptions = {
	storage: diskStorage({
		destination: (_req, _file, cb) => {
			cb(null, os.tmpdir())
		},
		filename: (_req, file, cb) => {
			const ext = path.extname(file.originalname) || ".bin"
			cb(null, `${randomUUID()}${ext}`)
		},
	}),
	limits: { fileSize: uploadLimitsBytes },
}

@Controller({ path: "files", version: "1" })
@UseGuards(QlegalSessionGuard)
export class FilesController {
	constructor(
		private readonly filesService: FilesService,
		private readonly resumable: ResumableUploadsService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@Post()
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	@TenantSubOrgFromInput("sub_org_id")
	@UseGuards(TenancyGuard, RoleGuard)
	@Roles("enp", "sub_org_admin", "admin", "super_admin")
	async upload(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<FileUploadResult> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q) {
			throw new BadRequestException("Missing session")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		const subOrgId = String(req.query["sub_org_id"] ?? "")
		const body = req.body as Record<string, unknown>
		if (q.role !== "enp" && String(body["purpose"] ?? "") !== "org_logo") {
			throw new BadRequestException("Only firm logos can be uploaded from this account")
		}
		return this.filesService.uploadMultipart({
			subOrgId,
			userId: q.userId,
			file,
			rawBucket: body["bucket"],
			rawPurpose: body["purpose"],
			bodySubOrgId: body["sub_org_id"],
		})
	}

	/**
	 * Client-friendly upload path for document-review attachments. The caller
	 * supplies the picked notary's user id (`notary_id`) instead of a sub-org;
	 * the server resolves the sub-org from the notary's ENP profile. This is
	 * how clients can attach files without belonging to a sub-org themselves.
	 */
	@Post("for-notary")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadForNotary(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<FileUploadResult> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q) {
			throw new BadRequestException("Missing session")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		const body = req.body as Record<string, unknown>
		const rawNotaryId = body["notary_id"] ?? req.query["notary_id"]
		if (typeof rawNotaryId !== "string" || rawNotaryId.trim().length === 0) {
			throw new BadRequestException("Form field `notary_id` is required")
		}
		return this.filesService.uploadAppointmentAttachmentForNotary({
			notaryUserId: rawNotaryId.trim(),
			userId: q.userId,
			file,
		})
	}

	/**
	 * Secretary uploads on behalf of a firm client. File ownership is attributed to
	 * the client so the review create path can reuse client attachment checks.
	 */
	@Post("for-notary-on-behalf")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	@UseGuards(RoleGuard)
	@Roles("secretary")
	async uploadForNotaryOnBehalf(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ fileObjectId: string }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q) {
			throw new BadRequestException("Missing session")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		const body = req.body as Record<string, unknown>
		const rawNotaryId = body["notary_id"] ?? req.query["notary_id"]
		const rawClientId = body["client_user_id"] ?? req.query["client_user_id"]
		if (typeof rawNotaryId !== "string" || rawNotaryId.trim().length === 0) {
			throw new BadRequestException("Form field `notary_id` is required")
		}
		if (typeof rawClientId !== "string" || rawClientId.trim().length === 0) {
			throw new BadRequestException("Form field `client_user_id` is required")
		}
		return this.filesService.uploadAppointmentAttachmentForNotaryOnBehalf({
			secretaryUserId: q.userId,
			clientUserId: rawClientId.trim(),
			notaryUserId: rawNotaryId.trim(),
			file,
		})
	}

	@Post("for-open-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadForOpenPool(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ fileObjectId: string; mimeType: string }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q) {
			throw new BadRequestException("Missing session")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		return this.filesService.uploadOpenDocumentForClient({
			userId: q.userId,
			activeContext: q.activeContext,
			file,
		})
	}

	/**
	 * Joins a client's photographed pages into one stored PDF (MUL-2).
	 *
	 * The phone uploads a capture page by page; this turns the set into the one document
	 * the client photographed, so it is booked, plotted, signed and billed once.
	 */
	@Post("combine")
	@UseInterceptors(SessionContextInterceptor)
	async combinePages(
		@Body() body: { fileObjectIds?: unknown; title?: unknown } | undefined,
		@Req() req: Request
	): Promise<CombinedUploadResult> {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		const ids = body?.fileObjectIds
		if (!Array.isArray(ids) || !ids.every(id => typeof id === "string" && id.length > 0)) {
			throw new BadRequestException("`fileObjectIds` must be a list of file ids")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		return this.filesService.combineOpenDocumentPagesForClient({
			userId: q.userId,
			activeContext: q.activeContext,
			fileObjectIds: ids as string[],
			title: typeof body?.title === "string" ? body.title : null,
		})
	}

	@Post("commission-opposition")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadCommissionOpposition(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ applicationId: string; fileObjectId: string }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q) {
			throw new BadRequestException("Missing session")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		const body = req.body as Record<string, unknown>
		const rawHearingRoomId = body["hearing_room_id"] ?? req.query["hearing_room_id"]
		if (typeof rawHearingRoomId !== "string" || rawHearingRoomId.trim().length === 0) {
			throw new BadRequestException("Form field `hearing_room_id` is required")
		}
		return this.filesService.uploadCommissionOpposition({
			hearingRoomId: rawHearingRoomId.trim(),
			userId: q.userId,
			file,
		})
	}

	@Post("void-request-attachment")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadVoidRequestAttachment(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ fileObjectId: string }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q) {
			throw new BadRequestException("Missing session")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		const body = req.body as Record<string, unknown>
		const appointmentId = body["appointment_id"]
		const documentFileId = body["document_file_id"]
		if (typeof appointmentId !== "string" || appointmentId.trim().length === 0) {
			throw new BadRequestException("Form field `appointment_id` is required")
		}
		if (typeof documentFileId !== "string" || documentFileId.trim().length === 0) {
			throw new BadRequestException("Form field `document_file_id` is required")
		}
		const { fileObjectId } = await this.filesService.uploadVoidRequestAttachment({
			appointmentId: appointmentId.trim(),
			documentFileId: documentFileId.trim(),
			userId: q.userId,
			file,
		})
		return { fileObjectId }
	}

	@Post("dm-attachment")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadDmAttachment(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ fileObjectId: string }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q) {
			throw new BadRequestException("Missing session")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		const body = req.body as Record<string, unknown>
		const rawConversationId = body["conversation_id"] ?? req.query["conversation_id"]
		if (typeof rawConversationId !== "string" || rawConversationId.trim().length === 0) {
			throw new BadRequestException("Form field `conversation_id` is required")
		}
		return this.filesService.uploadDmAttachment({
			conversationId: rawConversationId.trim(),
			userId: q.userId,
			file,
		})
	}

	@Post("legal-template-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	@UseGuards(RoleGuard)
	@Roles("enp")
	async uploadLegalTemplate(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ fileObjectId: string }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q) {
			throw new BadRequestException("Missing session")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		return this.filesService.uploadLegalTemplateForEnp({
			userId: q.userId,
			file,
		})
	}

	/** No role gate: applicants are still `client` until onboarding completes. */
	@Post("enp-commission-certificate-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadEnpCommissionCertificate(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ fileObjectId: string; status: "pending" }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new BadRequestException("Missing session")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		return this.filesService.uploadEnpCommissionCertificate({
			userId: q.userId,
			file,
		})
	}

	@Post("quote-payment-proof-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadQuotePaymentProof(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ fileObjectId: string }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new BadRequestException("Missing session")
		}
		const body = req.body as Record<string, unknown>
		const rawAppointmentId = body["appointment_id"]
		if (typeof rawAppointmentId !== "string" || rawAppointmentId.trim().length === 0) {
			throw new BadRequestException("Form field `appointment_id` is required")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		return this.filesService.uploadQuotePaymentProof({
			userId: q.userId,
			appointmentId: rawAppointmentId.trim(),
			file,
		})
	}

	@Post("qredit-purchase-proof-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadQreditPurchaseProof(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ fileObjectId: string }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new BadRequestException("Missing session")
		}
		const body = req.body as Record<string, unknown>
		const rawIntentId = body["payment_intent_id"]
		if (typeof rawIntentId !== "string" || rawIntentId.trim().length === 0) {
			throw new BadRequestException("Form field `payment_intent_id` is required")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		return this.filesService.uploadQreditPurchaseProof({
			userId: q.userId,
			paymentIntentId: rawIntentId.trim(),
			file,
		})
	}

	@Post("enterprise-intake-template-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	@UseGuards(RoleGuard)
	@Roles("sub_org_admin")
	async uploadEnterpriseIntakeTemplate(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ fileObjectId: string }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new BadRequestException("Missing session")
		}
		const subOrgId = q.subOrgIds[0]
		if (!subOrgId) {
			throw new BadRequestException("No sub-organization is assigned to this admin")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		return this.filesService.uploadIntakeTemplateForFirmAdmin({
			userId: q.userId,
			subOrgId,
			file,
		})
	}

	/**
	 * BEN-5 — resumable uploads (FR-DOC-03, NFR-OFF-02).
	 *
	 * Declared **before** `@Get(":id")`, or `uploads` would be read as a file object id and
	 * the tenancy guard would reject a route that has nothing to do with a file object yet.
	 */
	@Post("uploads")
	@UseInterceptors(SessionContextInterceptor)
	async beginUpload(
		@Body() body: Record<string, unknown>,
		@Req() req: Request
	): Promise<{ uploadId: string; receivedBytes: number }> {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		const filename = typeof body["filename"] === "string" ? body["filename"] : ""
		const mime = typeof body["mimeType"] === "string" ? body["mimeType"] : ""
		const totalBytes = Number(body["totalBytes"])
		if (!filename || !mime) {
			throw new BadRequestException("`filename` and `mimeType` are required")
		}
		if (totalBytes > uploadLimitsBytes) {
			// The same ceiling every other route applies, checked before a single byte is
			// accepted rather than after a user has spent their data allowance on it.
			throw new BadRequestException("File exceeds the maximum upload size")
		}
		return this.resumable.begin({ userId: q.userId, filename, mime, totalBytes })
	}

	/** How much has arrived — the offset a resuming client continues from. */
	@Get("uploads/:id")
	@UseInterceptors(SessionContextInterceptor)
	async uploadStatus(
		@Param("id") id: string,
		@Req() req: Request
	): Promise<{ uploadId: string; receivedBytes: number; totalBytes: number }> {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		return this.resumable.status(q.userId, id)
	}

	/**
	 * Appends the next chunk. The raw body is the bytes; `Upload-Offset` says where they go.
	 *
	 * The offset is checked against what the server holds rather than trusted, because a
	 * client that could assert its own offset could assert one past a gap.
	 */
	@Patch("uploads/:id")
	@UseInterceptors(SessionContextInterceptor)
	async appendChunk(
		@Param("id") id: string,
		@Req() req: Request
	): Promise<{ receivedBytes: number }> {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		const rawOffset = req.headers["upload-offset"]
		const offset = Number(typeof rawOffset === "string" ? rawOffset : NaN)
		if (!Number.isInteger(offset) || offset < 0) {
			throw new BadRequestException("`Upload-Offset` header is required")
		}
		const chunk = req.body
		if (!Buffer.isBuffer(chunk)) {
			throw new BadRequestException("Chunk body must be raw bytes")
		}
		return this.resumable.append(q.userId, id, offset, chunk)
	}

	/**
	 * Assembles the fragment into a file object, through the single-shot upload path.
	 *
	 * Answers with the **stored** mime type as well as the id (`WN-222`), because a Word
	 * document is converted to PDF on the way in and the client otherwise has no way to know
	 * which of the two it ended up with.
	 */
	@Post("uploads/:id/complete")
	@UseInterceptors(SessionContextInterceptor)
	async completeUpload(
		@Param("id") id: string,
		@Req() req: Request
	): Promise<{ fileObjectId: string; mimeType: string }> {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		return this.resumable.complete(q.userId, id)
	}

	@Get("quote-payment-proof/:appointmentId/content")
	@UseInterceptors(SessionContextInterceptor)
	async downloadQuotePaymentProof(
		@Param("appointmentId") appointmentId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new BadRequestException("Missing session")
		}
		const { stream, contentType, contentLength } =
			await this.filesService.openQuotePaymentProofStream({ userId: q.userId, appointmentId })
		res.setHeader("Content-Type", contentType)
		res.setHeader("Cache-Control", "private, no-store")
		if (contentLength > 0) {
			res.setHeader("Content-Length", String(contentLength))
		}
		stream.pipe(res)
	}

	@Get(":id")
	@UseInterceptors(SessionContextInterceptor)
	@UseGuards(FileObjectTenancyGuard)
	async download(
		@Param("id") id: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const variant = typeof req.query["variant"] === "string" ? req.query["variant"] : undefined
		const q = req.qlegalSessionContext!
		if (variant === "signed") {
			const payload = await this.filesService.getSignedDownloadUrl(id, q, 3600)
			res.status(200).json(payload)
			return
		}
		const { stream, contentType, contentLength } = await this.filesService.openDownloadStream(id, q)
		res.setHeader("Content-Type", contentType)
		if (contentLength > 0) {
			res.setHeader("Content-Length", String(contentLength))
		}
		stream.pipe(res)
	}

	@Delete(":id")
	@HttpCode(204)
	@UseInterceptors(SessionContextInterceptor)
	@UseGuards(FileObjectTenancyGuard)
	@AuditEvent({ eventType: "files.soft_deleted", targetTable: "file_objects" })
	async remove(@Param("id") id: string, @Req() req: Request): Promise<void> {
		const q = req.qlegalSessionContext!
		await this.filesService.softDelete(id, q)
	}
}

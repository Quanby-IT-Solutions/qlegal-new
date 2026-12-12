import {
	BadRequestException,
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	NotFoundException,
	Param,
	Patch,
	PayloadTooLargeException,
	Post,
	Query,
	Req,
	Res,
	UnauthorizedException,
	UploadedFile,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import { FileInterceptor } from "@nestjs/platform-express"
import { randomUUID } from "node:crypto"
import * as os from "node:os"
import * as path from "node:path"
import { ORPCError } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Express, Request, Response } from "express"
import { diskStorage } from "multer"

import {
	AdminUploadEnpCommissionCertificateFieldsSchema,
	type AdminUploadEnpCommissionCertificateFields,
	type AdminUploadEnpCommissionCertificateResult,
} from "@repo/contracts"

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
import { hasS3Credentials, localFileStorageRoot } from "./file-storage.adapter"
import {
	type CombinedUploadResult,
	discardTempUpload,
	FilesService,
	type FileUploadResult,
} from "./files.service"
import {
	LocalDiskPathError,
	localDiskSigningSecret,
	LocalDiskTokenError,
	openLocalDiskObject,
} from "./local-disk-signed-url"
import { fileResponseHeaders } from "./lib/file-response-headers"
import { RESUMABLE_UPLOAD_MAX_BYTES, ResumableUploadsService } from "./resumable-uploads.service"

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
		private readonly rateLimit: SlidingWindowRateLimitService,
		private readonly resumable: ResumableUploadsService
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
		const rawPurpose = body["purpose"] ?? req.query["purpose"]
		try {
			return await this.filesService.uploadAppointmentAttachmentForNotary({
				notaryUserId: rawNotaryId.trim(),
				userId: q.userId,
				file,
				clientActiveContext: q.activeContext,
				appointmentPurpose:
					rawPurpose === "notarization" || rawPurpose === "consultation" ? rawPurpose : undefined,
			})
		} catch (e) {
			// T-007 QA: `assertEnpCanNotarize` throws an oRPC BAD_REQUEST, which this REST route
			// would surface as a 500. Keep its message (the web maps the §9 copy by message).
			if (e instanceof ORPCError && e.code === "BAD_REQUEST") {
				throw new BadRequestException(e.message)
			}
			throw e
		}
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

	/** ENP uploads a prepared document for a client before sending the quote in one step. */
	// No @Roles("enp"): firm owners who are ENPs resolve to sub_org_admin. The service
	// requires a certified ENP and a client in that ENP's scope instead.
	@Post("for-client")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadForClient(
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
		const rawClientId = body["client_user_id"] ?? req.query["client_user_id"]
		const rawClientEmail = body["client_email"] ?? req.query["client_email"]
		if (typeof rawClientId !== "string" || rawClientId.trim().length === 0) {
			throw new BadRequestException("Form field `client_user_id` is required")
		}
		return this.filesService.uploadAppointmentAttachmentForClientByEnp({
			enpUserId: q.userId,
			clientUserId: rawClientId.trim(),
			clientEmail: typeof rawClientEmail === "string" ? rawClientEmail.trim() : undefined,
			activeContext: q.activeContext,
			file,
		})
	}

	@Post("for-open-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadForOpenPool(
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
		return this.filesService.uploadOpenDocumentForClient({
			userId: q.userId,
			activeContext: q.activeContext,
			file,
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
	): Promise<{ fileObjectId: string; status: "pending" | "approved" }> {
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

	/**
	 * Superadmin uploads a commission certificate for a lawyer or client user; it is approved at
	 * once (T-007 scope addition). Multipart: `file` (required), `userId`, `replace` (`true` to
	 * replace a pending or approved certificate), `clearRevocation` (`true` to clear an active
	 * revocation), optional `expectedRevision`. A missing `replace` or `clearRevocation`, or a stale
	 * revision, is a `409` whose `error.details.code` says which.
	 *
	 * Super admin and Operations Admin (T-008, Ken: Operations Admin gets upload on behalf).
	 */
	@Post("admin/enp-commission-certificate-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	@UseGuards(RoleGuard)
	@Roles("super_admin", "maxwell")
	async adminUploadEnpCommissionCertificate(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Body() body: Record<string, unknown>,
		@Req() req: Request
	): Promise<AdminUploadEnpCommissionCertificateResult> {
		if (!file) {
			throw new BadRequestException("Choose the certificate file to upload.")
		}
		let actorUserId: string
		let fields: AdminUploadEnpCommissionCertificateFields
		try {
			const q = req.qlegalSessionContext
			if (!q?.userId) {
				throw new BadRequestException("Missing session")
			}
			const parsed = AdminUploadEnpCommissionCertificateFieldsSchema.safeParse(body ?? {})
			if (!parsed.success) {
				throw new BadRequestException(parsed.error.issues[0]?.message ?? "Invalid upload")
			}
			await this.rateLimit.check(`file-upload:${q.userId}`, {
				limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
				windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
				message: "File upload rate limit exceeded. Try again later.",
			})
			actorUserId = q.userId
			fields = parsed.data
		} catch (error) {
			// Refused before the service: drop the multer temp file (T-007 review).
			await discardTempUpload(file)
			throw error
		}
		return this.filesService.adminUploadEnpCommissionCertificateForUser({
			actorUserId,
			file,
			fields,
		})
	}

	/**
	 * Super admin uploads one side of a government ID HyperVerge does not support, for the manual
	 * ID dialog in admin Users. Multipart: `file` (JPEG, PNG or WebP, 10 MB), `userId` (the user
	 * the ID belongs to). Returns the `qlegal-kyc` file id the manual ID save then references.
	 */
	@Post("admin/manual-id-image-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	@UseGuards(RoleGuard)
	@Roles("super_admin")
	async adminUploadManualIdImage(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Body() body: Record<string, unknown>,
		@Req() req: Request
	): Promise<{ fileObjectId: string }> {
		if (!file) {
			throw new BadRequestException("Choose the ID image to upload.")
		}
		let targetUserId: string
		try {
			const q = req.qlegalSessionContext
			if (!q?.userId) {
				throw new BadRequestException("Missing session")
			}
			const rawUserId = typeof body?.userId === "string" ? body.userId.trim() : ""
			if (!rawUserId) {
				throw new BadRequestException("Missing userId")
			}
			await this.rateLimit.check(`file-upload:${q.userId}`, {
				limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
				windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
				message: "File upload rate limit exceeded. Try again later.",
			})
			targetUserId = rawUserId
		} catch (error) {
			await discardTempUpload(file)
			throw error
		}
		return this.filesService.adminUploadManualIdImage({ targetUserId, file })
	}

	@Post("lawyer-document-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadLawyerDocument(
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
		const rawPurpose = body["purpose"]
		const allowed = ["lawyer_ibp_card", "lawyer_mcle_certificate", "lawyer_ptr_receipt"] as const
		if (
			typeof rawPurpose !== "string" ||
			!allowed.includes(rawPurpose as (typeof allowed)[number])
		) {
			throw new BadRequestException(`Field "purpose" must be one of: ${allowed.join(", ")}`)
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		return this.filesService.uploadLawyerVerificationDocument({
			userId: q.userId,
			file,
			purpose: rawPurpose as (typeof allowed)[number],
		})
	}

	@Post("lawyer-verification-submit")
	@UseInterceptors(SessionContextInterceptor)
	async submitLawyerVerification(@Req() req: Request): Promise<{ status: "pending" }> {
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new BadRequestException("Missing session")
		}
		return this.filesService.submitLawyerVerification(q.userId)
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

	@Post("recording-extension-proof-upload")
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async uploadRecordingExtensionProof(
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
		return this.filesService.uploadRecordingExtensionProof({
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
		const intentId = typeof req.query["intentId"] === "string" ? req.query["intentId"] : undefined
		const { stream, contentType, contentLength } =
			await this.filesService.openQuotePaymentProofStream({
				userId: q.userId,
				appointmentId,
				intentId,
			})
		res.setHeader("Content-Type", contentType)
		res.setHeader("Cache-Control", "private, no-store")
		if (contentLength > 0) {
			res.setHeader("Content-Length", String(contentLength))
		}
		stream.pipe(res)
	}

	/**
	 * Streams one local-disk object. The HMAC token is the authorization, the same
	 * way an S3 presigned URL is. Registered as a static path so it is not captured
	 * by `GET files/:id`. Production object storage never reaches this handler.
	 */
	@Get("local-object")
	@AllowAnonymous()
	async downloadLocalObject(
		@Query("token") token: unknown,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		if (hasS3Credentials(env)) {
			throw new NotFoundException()
		}
		if (typeof token !== "string" || token.length === 0) {
			throw new UnauthorizedException("Invalid or expired file link")
		}
		let opened
		try {
			opened = await openLocalDiskObject({
				rootDir: localFileStorageRoot(env),
				token,
				secret: localDiskSigningSecret(process.env.NODE_ENV, env.LOCAL_DISK_SIGNING_SECRET),
				rangeHeader: typeof req.headers.range === "string" ? req.headers.range : undefined,
			})
		} catch (error) {
			if (error instanceof LocalDiskTokenError) {
				throw new UnauthorizedException("Invalid or expired file link")
			}
			if (error instanceof LocalDiskPathError && error.reason === "invalid") {
				throw new BadRequestException("Invalid storage key")
			}
			throw new NotFoundException("Object not found in local disk storage")
		}
		res.status(opened.statusCode)
		res.setHeader("Content-Type", opened.contentType)
		res.setHeader("Content-Length", String(opened.contentLength))
		res.setHeader("Accept-Ranges", "bytes")
		// The page is localhost:3001 and this file is 127.0.0.1:3080. Helmet's
		// default same-origin CORP would hide the body from that cross-site read.
		res.setHeader("Cross-Origin-Resource-Policy", "cross-origin")
		res.setHeader("Cache-Control", "private, no-store")
		res.setHeader("X-Content-Type-Options", "nosniff")
		if (opened.contentRange) res.setHeader("Content-Range", opened.contentRange)
		opened.stream.on("error", () => {
			if (!res.headersSent) res.status(404)
			res.destroy()
		})
		opened.stream.pipe(res)
	}

	/**
	 * Joins a client's photographed pages into one stored PDF (mobile app).
	 *
	 * Takes the page file ids in order; answers with the combined file and the pages it
	 * was built from.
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

	/**
	 * Resumable open-pool upload for the mobile app: begin a session.
	 *
	 * Declared before `@Get(":id")`, or `uploads` would be read as a file object id.
	 */
	@Post("uploads")
	@UseInterceptors(SessionContextInterceptor)
	async beginUpload(
		@Body() body: Record<string, unknown> | undefined,
		@Req() req: Request
	): Promise<{ uploadId: string; receivedBytes: number }> {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		const filename = typeof body?.["filename"] === "string" ? body["filename"].trim() : ""
		const mime = typeof body?.["mimeType"] === "string" ? body["mimeType"].trim() : ""
		const totalBytes = Number(body?.["totalBytes"])
		if (!filename || !mime) {
			throw new BadRequestException("`filename` and `mimeType` are required")
		}
		if (totalBytes > RESUMABLE_UPLOAD_MAX_BYTES) {
			// The destination bucket's cap (qlegal-documents), checked before any byte arrives
			// and before the rate limit spends a slot. The service checks it again.
			throw new PayloadTooLargeException(
				`File exceeds maximum size of ${RESUMABLE_UPLOAD_MAX_BYTES} bytes for bucket "qlegal-documents"`
			)
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		return this.resumable.begin({ userId: q.userId, filename, mime, totalBytes })
	}

	/** How much of a resumable upload has arrived: the offset the client continues from. */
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

	/** Appends the next chunk: the raw body is the bytes, `Upload-Offset` says where they go. */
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
		if (!Number.isSafeInteger(offset) || offset < 0) {
			throw new BadRequestException("`Upload-Offset` header is required")
		}
		const chunk: unknown = req.body
		if (!Buffer.isBuffer(chunk)) {
			throw new BadRequestException("Chunk body must be raw bytes")
		}
		return this.resumable.append(q.userId, id, offset, chunk)
	}

	/** Assembles a resumable upload into a file object through the open-pool upload path. */
	@Post("uploads/:id/complete")
	@UseInterceptors(SessionContextInterceptor)
	async completeUpload(
		@Param("id") id: string,
		@Req() req: Request
	): Promise<{ fileObjectId: string; mimeType: string }> {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		return this.resumable.complete(q.userId, id, q.activeContext)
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
			// T-009 M2/L-c: null = no signed URL or storage key for this caller. Answer the JSON
			// variant with `{ url: null }` (callers then fetch this route without `variant`, which
			// streams); never a file body where JSON is expected.
			res.status(200).json(payload ?? { url: null })
			return
		}
		const { stream, contentType, contentLength, fileName } =
			await this.filesService.openDownloadStream(id, q)
		// T-013: nosniff, a sandbox CSP, and an RFC 5987 disposition (`?download=1` → attachment).
		const headers = fileResponseHeaders({
			contentType,
			fileName: fileName ?? `file-${id}`,
			download: req.query["download"] === "1",
		})
		for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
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

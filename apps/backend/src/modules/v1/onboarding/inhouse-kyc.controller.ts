import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import {
	BadRequestException,
	Body,
	Controller,
	Delete,
	Get,
	Headers,
	HttpCode,
	Param,
	Post,
	Req,
	UploadedFile,
	UploadedFiles,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import { FileFieldsInterceptor, FileInterceptor } from "@nestjs/platform-express"
import { randomUUID } from "node:crypto"
import * as os from "node:os"
import type { Express, Request } from "express"
import { diskStorage } from "multer"

import { SessionContextInterceptor } from "@/common/session/session-context.interceptor"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { InhouseKycHandoffService } from "./inhouse-kyc-handoff.service"
import { InhouseKycService } from "./inhouse-kyc.service"

const multerOptions = {
	storage: diskStorage({
		destination: (_req, _file, cb) => cb(null, os.tmpdir()),
		filename: (_req, _file, cb) => cb(null, `qkyc-${randomUUID()}.upload`),
	}),
	limits: { fileSize: 12 * 1024 * 1024, files: 3 },
}

const precheckMulter = { ...multerOptions, limits: { fileSize: 12 * 1024 * 1024, files: 1 } }

const VERIFY_FIELDS = [
	{ name: "id_image", maxCount: 1 },
	{ name: "id_back", maxCount: 1 },
	{ name: "selfie", maxCount: 1 },
]

type VerifyUpload =
	| { id_image?: Express.Multer.File[]; id_back?: Express.Multer.File[]; selfie?: Express.Multer.File[] }
	| undefined

/** In-house eKYC (qkyc). Active only when KYC_PROVIDER=inhouse; HyperVerge is used otherwise. */
@Controller({ path: "onboarding/inhouse-kyc", version: "1" })
@UseGuards(QlegalSessionGuard)
export class InhouseKycController {
	constructor(
		private readonly service: InhouseKycService,
		private readonly handoff: InhouseKycHandoffService
	) {}

	@Get("config")
	@UseInterceptors(SessionContextInterceptor)
	config() {
		return this.service.getConfig()
	}

	@Post("verify")
	@HttpCode(200)
	@UseInterceptors(
		SessionContextInterceptor,
		FileFieldsInterceptor(VERIFY_FIELDS, multerOptions)
	)
	async verify(
		@UploadedFiles()
		files: VerifyUpload,
		@Req() req: Request,
		@Body() body: Record<string, unknown> | undefined
	) {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		return this.service.verify(
			q.userId,
			{ idImage: files?.id_image?.[0], selfie: files?.selfie?.[0], idBack: files?.id_back?.[0] },
			body?.["id_type_hint"]
		)
	}

	/** Stage 2 capture quality gate for one photo (multipart image + kind). */
	@Post("precheck")
	@HttpCode(200)
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("image", precheckMulter))
	async precheck(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request,
		@Body() body: Record<string, unknown> | undefined
	) {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		return this.service.precheck(q.userId, file, body?.["kind"])
	}

	/** "Continue on your phone": create a single-use, time-limited link for this user's session. */
	@Post("handoff")
	@HttpCode(200)
	@UseInterceptors(SessionContextInterceptor)
	createHandoff(@Req() req: Request) {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		return this.handoff.create(q.userId)
	}

	@Get("handoff/:id")
	@UseInterceptors(SessionContextInterceptor)
	handoffStatus(@Req() req: Request, @Param("id") id: string) {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		return this.handoff.status(q.userId, id)
	}

	@Delete("handoff/:id")
	@UseInterceptors(SessionContextInterceptor)
	cancelHandoff(@Req() req: Request, @Param("id") id: string) {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		return this.handoff.cancel(q.userId, id)
	}
}

/**
 * Phone side of "Continue on your phone". No login on the phone: the link token (plus the device secret
 * returned on first open, sent as X-Handoff-Device) identifies the desktop user's verification session.
 */
@Controller({ path: "onboarding/inhouse-kyc/phone", version: "1" })
@AllowAnonymous()
export class InhouseKycPhoneController {
	constructor(private readonly handoff: InhouseKycHandoffService) {}

	@Post(":token/open")
	@HttpCode(200)
	open(
		@Param("token") token: string,
		@Headers("x-handoff-device") device: string | undefined,
		@Req() req: Request
	) {
		return this.handoff.open(token, device, req.ip ?? "unknown")
	}

	@Post(":token/precheck")
	@HttpCode(200)
	@UseInterceptors(FileInterceptor("image", precheckMulter))
	precheck(
		@Param("token") token: string,
		@Headers("x-handoff-device") device: string | undefined,
		@UploadedFile() file: Express.Multer.File | undefined,
		@Body() body: Record<string, unknown> | undefined
	) {
		return this.handoff.precheck(token, device, file, body?.["kind"])
	}

	@Post(":token/verify")
	@HttpCode(200)
	@UseInterceptors(FileFieldsInterceptor(VERIFY_FIELDS, multerOptions))
	verify(
		@Param("token") token: string,
		@Headers("x-handoff-device") device: string | undefined,
		@UploadedFiles() files: VerifyUpload,
		@Body() body: Record<string, unknown> | undefined
	) {
		return this.handoff.verify(
			token,
			device,
			{ idImage: files?.id_image?.[0], selfie: files?.selfie?.[0], idBack: files?.id_back?.[0] },
			body?.["id_type_hint"]
		)
	}
}

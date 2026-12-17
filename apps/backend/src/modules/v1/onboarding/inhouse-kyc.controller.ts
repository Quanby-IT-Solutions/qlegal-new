import {
	BadRequestException,
	Body,
	Controller,
	Get,
	HttpCode,
	Post,
	Req,
	UploadedFiles,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import { FileFieldsInterceptor } from "@nestjs/platform-express"
import { randomUUID } from "node:crypto"
import * as os from "node:os"
import type { Express, Request } from "express"
import { diskStorage } from "multer"

import { SessionContextInterceptor } from "@/common/session/session-context.interceptor"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { InhouseKycService } from "./inhouse-kyc.service"

const multerOptions = {
	storage: diskStorage({
		destination: (_req, _file, cb) => cb(null, os.tmpdir()),
		filename: (_req, _file, cb) => cb(null, `qkyc-${randomUUID()}.upload`),
	}),
	limits: { fileSize: 12 * 1024 * 1024, files: 2 },
}

/** In-house eKYC (qkyc). Active only when KYC_PROVIDER=inhouse; HyperVerge is used otherwise. */
@Controller({ path: "onboarding/inhouse-kyc", version: "1" })
@UseGuards(QlegalSessionGuard)
export class InhouseKycController {
	constructor(private readonly service: InhouseKycService) {}

	@Get("config")
	@UseInterceptors(SessionContextInterceptor)
	config() {
		return this.service.getConfig()
	}

	@Post("verify")
	@HttpCode(200)
	@UseInterceptors(
		SessionContextInterceptor,
		FileFieldsInterceptor(
			[
				{ name: "id_image", maxCount: 1 },
				{ name: "selfie", maxCount: 1 },
			],
			multerOptions
		)
	)
	async verify(
		@UploadedFiles()
		files: { id_image?: Express.Multer.File[]; selfie?: Express.Multer.File[] } | undefined,
		@Req() req: Request,
		@Body() body: Record<string, unknown> | undefined
	) {
		const q = req.qlegalSessionContext
		if (!q) throw new BadRequestException("Missing session")
		return this.service.verify(
			q.userId,
			{ idImage: files?.id_image?.[0], selfie: files?.selfie?.[0] },
			body?.["id_type_hint"]
		)
	}
}

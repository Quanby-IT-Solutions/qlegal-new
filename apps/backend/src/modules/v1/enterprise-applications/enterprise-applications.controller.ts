import {
	BadRequestException,
	Controller,
	Get,
	Param,
	Post,
	Res,
	UploadedFile,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import { FileInterceptor } from "@nestjs/platform-express"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Express, Response } from "express"
import { memoryStorage } from "multer"

import { EnterpriseApplicationDocumentTypeSchema } from "@repo/contracts"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { v1 } from "@/config/api-versions.config"
import { env } from "@/config/env.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"
import { getClientIp } from "@/common/http/client-ip"

import { EnterpriseApplicationsService } from "./enterprise-applications.service"

const multerOptions = {
	storage: memoryStorage(),
	limits: { fileSize: 8 * 1024 * 1024 },
}

@Controller({ path: "enterprise-applications", version: "1" })
export class EnterpriseApplicationsUploadController {
	constructor(
		private readonly enterpriseApplicationsService: EnterpriseApplicationsService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@Post("documents")
	@AllowAnonymous()
	@UseInterceptors(FileInterceptor("file", multerOptions))
	async uploadDocument(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Res({ passthrough: true }) res: Response
	) {
		const req = res.req
		const ip = getClientIp(req) || "unknown"
		await this.rateLimit.check(`enterprise-app-upload:${ip}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "Document upload rate limit exceeded. Try again later.",
		})

		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}

		const body = req.body as Record<string, unknown>
		const parsedType = EnterpriseApplicationDocumentTypeSchema.safeParse(body["documentType"])
		if (!parsedType.success) {
			throw new BadRequestException("Valid documentType is required")
		}

		return this.enterpriseApplicationsService.uploadDocument({
			documentType: parsedType.data,
			file,
		})
	}
}

@Controller()
export class EnterpriseApplicationsController {
	constructor(private readonly enterpriseApplicationsService: EnterpriseApplicationsService) {}

	@Implement(v1.enterpriseApplication.submit)
	@AllowAnonymous()
	async submitEnterpriseApplication() {
		return implement(v1.enterpriseApplication.submit).handler(async ({ input }) => {
			return this.enterpriseApplicationsService.submit(input)
		})
	}

	@Implement(v1.enterpriseApplication.getById)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin", "sales")
	async getEnterpriseApplication() {
		return implement(v1.enterpriseApplication.getById).handler(async ({ input }) => {
			return this.enterpriseApplicationsService.getById(input.id)
		})
	}
}

@Controller({ path: "enterprise-applications", version: "1" })
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("admin", "super_admin", "sales")
export class EnterpriseApplicationsDocumentDownloadController {
	constructor(private readonly enterpriseApplicationsService: EnterpriseApplicationsService) {}

	@Get(":applicationId/documents/:documentId/download")
	async download(
		@Param("applicationId") applicationId: string,
		@Param("documentId") documentId: string,
		@Res() res: Response
	) {
		const doc = await this.enterpriseApplicationsService.getDocumentContent({
			applicationId,
			documentId,
		})
		const buffer = Buffer.from(doc.contentBase64, "base64")
		const inline = String(res.req.query["inline"] ?? "") === "1"
		res.setHeader("Content-Type", doc.mimeType)
		res.setHeader(
			"Content-Disposition",
			`${inline ? "inline" : "attachment"}; filename="${doc.fileName.replace(/"/g, "")}"`
		)
		res.send(buffer)
	}
}

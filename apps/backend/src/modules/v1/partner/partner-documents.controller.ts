import {
	BadRequestException,
	Body,
	Controller,
	Get,
	Param,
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
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Express, Request, Response } from "express"
import { diskStorage } from "multer"

import type { PartnerDocument } from "@repo/contracts"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import {
	IntegrationApiKeyGuard,
	RequireIntegrationScope,
} from "@/modules/v1/external-api/integration-api-key.guard"
import { MEETING_DOCUMENT_REQUEST_MAX_BYTES } from "@/modules/v1/files/file-buckets"

import {
	PartnerDocumentsService,
	type CreatePartnerDocumentFields,
} from "./partner-documents.service"
import { RmsDocumentReturnsService } from "./rms-document-returns.service"
import { RmsDocumentStatusService } from "./rms-document-status.service"

const multerOptions = {
	storage: diskStorage({
		destination: (_req, _file, cb) => cb(null, os.tmpdir()),
		filename: (_req, file, cb) =>
			cb(null, `${randomUUID()}${path.extname(file.originalname) || ".bin"}`),
	}),
	limits: { fileSize: MEETING_DOCUMENT_REQUEST_MAX_BYTES },
}

function requireApiKeyId(req: Request): string {
	const id = req.integrationApiKey?.id
	if (!id) throw new UnauthorizedException("API key required")
	return id
}

/** Multipart upload and PDF download for partner documents (status is `GET /partner/documents/{id}` via oRPC). */
@Controller({ path: "partner/documents", version: "1" })
@AllowAnonymous()
@UseGuards(IntegrationApiKeyGuard)
@RequireIntegrationScope("notarization")
export class PartnerDocumentsController {
	constructor(
		private readonly service: PartnerDocumentsService,
		private readonly rmsStatus: RmsDocumentStatusService,
		private readonly rmsReturns: RmsDocumentReturnsService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@Post()
	@UseInterceptors(FileInterceptor("file", multerOptions))
	async create(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Body() body: CreatePartnerDocumentFields,
		@Req() req: Request
	): Promise<PartnerDocument> {
		const apiKeyId = requireApiKeyId(req)
		await this.rateLimit.check(`partner-document-upload:${apiKeyId}`, {
			limit: 120,
			windowMs: 60_000,
			message: "Too many documents sent. Try again in a minute.",
		})
		return this.service.create(apiKeyId, file, body ?? {})
	}

	@Post("rms")
	@UseInterceptors(FileInterceptor("file", multerOptions))
	async createRms(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Body() body: CreatePartnerDocumentFields & Record<string, unknown>,
		@Req() req: Request
	) {
		const apiKeyId = requireApiKeyId(req)
		try {
			await this.rateLimit.check(`rms-document-upload:${apiKeyId}`, {
				limit: 30,
				windowMs: 60_000,
				message: "Too many transfers. Try again shortly.",
			})
			const token = req.headers["x-qlegal-connection-token"]
			return await this.service.createRms(
				apiKeyId,
				typeof token === "string" ? token : undefined,
				file,
				body ?? {}
			)
		} finally {
			if (file)
				await import("node:fs/promises").then(fs => fs.unlink(file.path).catch(() => undefined))
		}
	}

	@Get("rms/:id")
	rmsReceipt(
		@Param("id") id: string,
		@Query("organizationId") organizationId: string,
		@Req() req: Request
	) {
		if (typeof organizationId !== "string" || !organizationId || organizationId.length > 200)
			throw new BadRequestException("Organization identity is required")
		return this.rmsStatus.receipt(requireApiKeyId(req), id, organizationId)
	}

	@Get(":id/notarized-file")
	async downloadNotarized(
		@Param("id") id: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		await this.service.streamNotarized(requireApiKeyId(req), id, res)
	}

	@Get(":id/return-artifact")
	returnArtifact(@Param("id") id: string, @Req() req: Request) {
		return this.rmsReturns.manifest(requireApiKeyId(req), id)
	}

	@Get(":id/returns/:deliveryId")
	returnDelivery(
		@Param("id") id: string,
		@Param("deliveryId") deliveryId: string,
		@Req() req: Request
	) {
		return this.rmsReturns.manifest(requireApiKeyId(req), id, deliveryId)
	}

	@Get(":id/returns/:deliveryId/file")
	async returnFile(
		@Param("id") id: string,
		@Param("deliveryId") deliveryId: string,
		@Req() req: Request,
		@Res() res: Response
	) {
		await this.rmsReturns.download(requireApiKeyId(req), id, deliveryId, res)
	}

	@Post(":id/returns/:deliveryId/retry")
	async retryReturn(
		@Param("id") id: string,
		@Param("deliveryId") deliveryId: string,
		@Req() req: Request
	) {
		const apiKeyId = requireApiKeyId(req)
		await this.rateLimit.check(`rms-return-retry:${apiKeyId}`, {
			limit: 10,
			windowMs: 60_000,
			message: "Too many reconciliation requests",
		})
		return this.rmsReturns.retry(apiKeyId, id, deliveryId)
	}
}

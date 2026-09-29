import {
	Body,
	Controller,
	Get,
	Param,
	Post,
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

	@Get(":id/notarized-file")
	async downloadNotarized(
		@Param("id") id: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		await this.service.streamNotarized(requireApiKeyId(req), id, res)
	}
}

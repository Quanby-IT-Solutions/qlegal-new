import {
	BadRequestException,
	Body,
	Controller,
	Get,
	HttpException,
	InternalServerErrorException,
	Param,
	Post,
	Req,
	Res,
	UploadedFile,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import { FileInterceptor } from "@nestjs/platform-express"
import { randomUUID } from "node:crypto"
import { readFile, unlink } from "node:fs/promises"
import * as os from "node:os"
import * as path from "node:path"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Express, Request, Response } from "express"
import { diskStorage } from "multer"

import { VerifyDocumentRateLimitGuard } from "./verify-document-rate-limit.guard"
import { VerifyService } from "./verify.service"

const VERIFY_PDF_MAX_BYTES = 20 * 1024 * 1024

const verifyUploadMulter = {
	storage: diskStorage({
		destination: (_req, _file, cb) => cb(null, os.tmpdir()),
		filename: (_req, file, cb) => {
			const ext = path.extname(file.originalname) || ".pdf"
			cb(null, `${randomUUID()}${ext}`)
		},
	}),
	limits: { fileSize: VERIFY_PDF_MAX_BYTES },
}

/**
 * Public HTTP endpoints for DocOnChain document verification (code JSON + multipart PDF).
 */
@Controller({ path: "verify/document", version: "1" })
@AllowAnonymous()
@UseGuards(VerifyDocumentRateLimitGuard)
export class VerifyHttpController {
	constructor(private readonly service: VerifyService) {}

	@Post()
	async verifyByCode(
		@Body()
		body: {
			code?: string
			qrCode?: string
			qr_code?: string
			actNumber?: string
			act_number?: string
			projectUuid?: string
			project_uuid?: string
		}
	) {
		return this.service.verifyDocument({
			code: body.code ?? body.qrCode ?? body.qr_code,
			actNumber: body.actNumber ?? body.act_number,
			projectUuid: body.projectUuid ?? body.project_uuid,
		})
	}

	@Post("upload")
	@UseInterceptors(FileInterceptor("file", verifyUploadMulter))
	async verifyUpload(@Req() req: Request, @UploadedFile() file: Express.Multer.File | undefined) {
		try {
			const body = (req.body ?? {}) as Record<string, unknown>
			const code = String(body.code ?? body.qr_code ?? "").trim() || undefined
			const actNumber = String(body.act_number ?? "").trim() || undefined
			const projectUuid = String(body.project_uuid ?? "").trim() || undefined

			if (!file && !code) {
				throw new BadRequestException("Upload a PDF file and/or provide a document code.")
			}

			const pdf = file?.path ? await readFile(file.path) : undefined
			return await this.service.verifyDocument({
				code,
				actNumber,
				projectUuid,
				pdf,
				filename: file?.originalname,
			})
		} finally {
			if (file?.path) {
				await unlink(file.path).catch(() => undefined)
			}
		}
	}

	@Get("certificate/:accessKey")
	async streamCertificate(
		@Req() req: Request,
		@Param("accessKey") accessKey: string,
		@Res() res: Response
	): Promise<void> {
		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"

		try {
			await this.service.streamCertificateOfCompletion(accessKey, res, { download })
		} catch (e) {
			if (res.headersSent) return
			if (e instanceof HttpException) throw e
			const msg = e instanceof Error ? e.message : String(e)
			throw new InternalServerErrorException(msg.slice(0, 500))
		}
	}
}

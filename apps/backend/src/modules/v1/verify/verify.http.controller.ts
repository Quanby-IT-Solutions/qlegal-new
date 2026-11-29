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
import { createHash, randomUUID } from "node:crypto"
import { readFile, unlink } from "node:fs/promises"
import * as os from "node:os"
import * as path from "node:path"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Express, Request, Response } from "express"
import { diskStorage } from "multer"

import type { DocumentHashLookupResult } from "@repo/contracts"

import { QsignDocumentVerificationService } from "@/modules/v1/qsign-document-access/qsign-document-verification.service"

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
 * Public document verification endpoints. `POST /verify/document` checks non-QS vault codes
 * against the local notarial ledger only (backfilled `qlegal-dc-code` + optional archived
 * PDF) — no live DocOnChain authenticity call. QS codes use `/verify/document/{code}`.
 * `POST /verify/document/upload` hashes the uploaded bytes and looks them up in our sealed
 * records (QS access rows, pre-code qsign seals, and archived PDFs), the same lookup as
 * `GET /document-verification/by-hash/{sha256}`.
 */
@Controller({ path: "verify/document", version: "1" })
@AllowAnonymous()
@UseGuards(VerifyDocumentRateLimitGuard)
export class VerifyHttpController {
	constructor(
		private readonly service: VerifyService,
		private readonly documentVerification: QsignDocumentVerificationService
	) {}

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

	/**
	 * Server-side fallback for the browser's hash lookup: SHA-256 of the exact uploaded
	 * bytes against the sealed records. The PDF is never parsed (password-protected files
	 * work), never sent to DocOnChain, and its temporary file is always removed.
	 */
	@Post("upload")
	@UseInterceptors(FileInterceptor("file", verifyUploadMulter))
	async verifyUpload(
		@Req() req: Request,
		@UploadedFile() file: Express.Multer.File | undefined
	): Promise<DocumentHashLookupResult> {
		try {
			if (!file?.path) {
				throw new BadRequestException("Upload the notarized PDF file to verify.")
			}
			const pdf = await readFile(file.path)
			if (!pdf.length) {
				throw new BadRequestException("The uploaded file is empty.")
			}
			const isPdfName = (file.originalname ?? "").toLowerCase().endsWith(".pdf")
			if (!isPdfName && pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
				throw new BadRequestException("Only PDF documents can be verified.")
			}
			const sha256 = createHash("sha256").update(pdf).digest("hex")
			return await this.documentVerification.lookupByHash(sha256, req)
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

import {
	BadRequestException,
	Body,
	Controller,
	Get,
	HttpCode,
	Param,
	Post,
	Req,
	Res,
} from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import {
	DocumentAccessUnlockInputSchema,
	type DocumentAccessHistory,
	type DocumentAccessIntegrity,
	type DocumentAccessLookupResult,
	type DocumentAccessSummary,
	type DocumentAccessUnlockResult,
	type DocumentAccessUsers,
} from "@repo/contracts"

import type { QsignDocumentAccessChannel } from "./lib/record-qsign-document-access"
import { QsignDocumentAccessService } from "./qsign-document-access.service"

/**
 * `?via=enb` tags views that started from the ENB View button. It is a label for the
 * history, not an authorization input, so an unknown value just reads as the verify page.
 */
function channelOf(req: Request): QsignDocumentAccessChannel {
	return req.query["via"] === "enb" ? "enb" : "verify_page"
}

function wantsDownload(req: Request): boolean {
	const value = req.query["download"]
	return value === "1" || value === "true" || value === "attachment"
}

/**
 * Public routes behind `/verify/document/{code}`, our own replacement for the DocOnChain
 * verify redirect. Anonymous at the auth layer on purpose: guests arrive by QR. The
 * service gates every read on the per-document password token (or an ENP / signer
 * session) and rate-limits by IP and by document.
 */
@Controller({ path: "document-access", version: "1" })
@AllowAnonymous()
export class QsignDocumentAccessHttpController {
	constructor(private readonly service: QsignDocumentAccessService) {}

	@Get(":code")
	lookup(@Param("code") code: string, @Req() req: Request): Promise<DocumentAccessLookupResult> {
		return this.service.lookup(code, req)
	}

	@Post(":code/unlock")
	@HttpCode(200)
	unlock(
		@Param("code") code: string,
		@Body() body: unknown,
		@Req() req: Request
	): Promise<DocumentAccessUnlockResult> {
		const parsed = DocumentAccessUnlockInputSchema.safeParse(body)
		if (!parsed.success) {
			const issues = parsed.error.issues
			const missingPassword = issues.some(issue => issue.path[0] === "password")
			const organization = issues.find(issue => issue.path.at(-1) === "organizationName")
			throw new BadRequestException(
				missingPassword
					? "Enter the document password."
					: (organization?.message ??
							"Tell us who you are before opening the document: choose how you are accessing it, enter your given name, surname and a valid email, and confirm the information is accurate.")
			)
		}
		return this.service.unlock(code, parsed.data, req, channelOf(req))
	}

	@Get(":code/summary")
	async summary(@Param("code") code: string, @Req() req: Request): Promise<DocumentAccessSummary> {
		const grant = await this.service.authorize(code, req)
		return this.service.summary(grant, req, channelOf(req))
	}

	@Get(":code/integrity")
	async integrity(
		@Param("code") code: string,
		@Req() req: Request
	): Promise<DocumentAccessIntegrity> {
		const grant = await this.service.authorize(code, req)
		return this.service.integrity(grant)
	}

	@Get(":code/history")
	async history(@Param("code") code: string, @Req() req: Request): Promise<DocumentAccessHistory> {
		const grant = await this.service.authorize(code, req)
		return this.service.history(grant)
	}

	@Get(":code/users")
	async users(@Param("code") code: string, @Req() req: Request): Promise<DocumentAccessUsers> {
		const grant = await this.service.authorize(code, req)
		return this.service.users(grant)
	}

	@Get(":code/pdf")
	async pdf(@Param("code") code: string, @Req() req: Request, @Res() res: Response): Promise<void> {
		// The one read a Tier 2 verifier token (email code) may make: the sealed PDF itself.
		const grant = await this.service.authorize(code, req, { verifierScope: true })
		await this.service.streamPdf(grant, req, res, {
			download: wantsDownload(req),
			channel: channelOf(req),
		})
	}

	@Get(":code/certificate-of-completion")
	async certificate(
		@Param("code") code: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const grant = await this.service.authorize(code, req)
		await this.service.streamCertificate(grant, req, res, channelOf(req))
	}
}

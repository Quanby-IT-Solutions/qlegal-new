import {
	BadRequestException,
	Body,
	Controller,
	Header,
	HttpCode,
	Param,
	Post,
	Req,
} from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import {
	RequestVerifierCodeInputSchema,
	VerifyVerifierCodeInputSchema,
	type VerifierCodeRequestResult,
	type VerifierCodeVerifyResult,
} from "@repo/contracts"

import type { QsignVerificationChannel } from "./lib/record-qsign-verification-event"
import { QsignVerifierCodeService } from "./qsign-verifier-code.service"

/** Same `?via=` labels as the Tier 1 scan, so every step of a session reads alike. */
function channelOf(req: Request): QsignVerificationChannel {
	const via = req.query["via"]
	if (via === "enb") return "enb"
	if (via === "entry") return "manual_entry"
	return "qr_link"
}

/**
 * Tier 2 email one-time code behind "View document" on `/verify/document/{code}` (SC QR
 * Verification V3). Anonymous on purpose: verifiers are not users. Rate-limited by IP,
 * email and document; the code is 6 digits, valid 5 minutes, 5 tries, emailed only.
 */
@Controller({ path: "document-verification", version: "1" })
@AllowAnonymous()
export class QsignVerifierCodeHttpController {
	constructor(private readonly service: QsignVerifierCodeService) {}

	@Post(":code/view-code")
	@HttpCode(200)
	@Header("Cache-Control", "no-store")
	request(
		@Param("code") code: string,
		@Body() body: unknown,
		@Req() req: Request
	): Promise<VerifierCodeRequestResult> {
		const parsed = RequestVerifierCodeInputSchema.safeParse(body)
		if (!parsed.success) {
			throw new BadRequestException(
				parsed.error.issues.find(issue => issue.path[0] === "organizationName")?.message ??
					"Tell us who you are: choose how you are accessing the document, enter your given name, surname and a valid email, and confirm the information is accurate."
			)
		}
		return this.service.requestCode(code, parsed.data, req, channelOf(req))
	}

	@Post(":code/view-code/:requestId/resend")
	@HttpCode(200)
	@Header("Cache-Control", "no-store")
	resend(
		@Param("code") code: string,
		@Param("requestId") requestId: string,
		@Req() req: Request
	): Promise<VerifierCodeRequestResult> {
		return this.service.resendCode(code, requestId, req, channelOf(req))
	}

	@Post(":code/view-code/:requestId/verify")
	@HttpCode(200)
	@Header("Cache-Control", "no-store")
	verify(
		@Param("code") code: string,
		@Param("requestId") requestId: string,
		@Body() body: unknown,
		@Req() req: Request
	): Promise<VerifierCodeVerifyResult> {
		const parsed = VerifyVerifierCodeInputSchema.safeParse(body)
		if (!parsed.success) throw new BadRequestException("Enter the 6-digit code.")
		return this.service.verifyCode(code, requestId, parsed.data.code, req, channelOf(req))
	}
}

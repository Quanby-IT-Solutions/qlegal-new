import { Controller, Get, Header, Param, Req } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { DocumentVerificationResult } from "@repo/contracts"

import type { QsignVerificationChannel } from "./lib/record-qsign-verification-event"
import { QsignDocumentVerificationService } from "./qsign-document-verification.service"

/**
 * `?via=` labels how the verifier arrived (QR / link by default, `entry` when typed on
 * /verify/document, `enb` from the notarial book). A label for the trail only.
 */
function channelOf(req: Request): QsignVerificationChannel {
	const via = req.query["via"]
	if (via === "enb") return "enb"
	if (via === "entry") return "manual_entry"
	return "qr_link"
}

/**
 * Tier 1 public verification behind `/verify/document/{code}` (SC QR Verification V3).
 * Anonymous on purpose: anyone holding the QR or the printed code may confirm the
 * document is genuine. Rate-limited by IP; every call is logged as a session.
 */
@Controller({ path: "document-verification", version: "1" })
@AllowAnonymous()
export class QsignDocumentVerificationHttpController {
	constructor(private readonly service: QsignDocumentVerificationService) {}

	@Get(":code")
	@Header("Cache-Control", "no-store")
	verify(@Param("code") code: string, @Req() req: Request): Promise<DocumentVerificationResult> {
		return this.service.verify(code, req, channelOf(req))
	}
}

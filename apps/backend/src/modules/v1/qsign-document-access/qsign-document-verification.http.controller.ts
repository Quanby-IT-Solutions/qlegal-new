import { Controller, Get, Header, Param, Req } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { DocumentHashLookupResult, DocumentVerificationResult } from "@repo/contracts"

import type { QsignVerificationChannel } from "./lib/record-qsign-verification-event"
import {
	QsignDocumentVerificationService,
	type QsignVerificationMethod,
} from "./qsign-document-verification.service"

/**
 * `?via=` labels how the verifier arrived (QR / link by default, `entry` when typed on
 * /verify/document, `upload` after a PDF upload matched on /verify/document, `enb` from
 * the notarial book). A label for the trail only.
 */
function channelOf(req: Request): QsignVerificationChannel {
	const via = req.query["via"]
	if (via === "enb") return "enb"
	if (via === "entry" || via === "upload") return "manual_entry"
	return "qr_link"
}

/** An upload is logged as `manual_entry` with `metadata.method = "upload"` (no migration). */
function methodOf(req: Request): QsignVerificationMethod | undefined {
	return req.query["via"] === "upload" ? "upload" : undefined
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

	/**
	 * Upload verification: the SHA-256 of the PDF's exact bytes, hashed in the browser so
	 * the file never leaves the device (and needs no password when encrypted).
	 */
	@Get("by-hash/:sha256")
	@Header("Cache-Control", "no-store")
	lookupByHash(
		@Param("sha256") sha256: string,
		@Req() req: Request
	): Promise<DocumentHashLookupResult> {
		return this.service.lookupByHash(sha256, req)
	}

	@Get(":code")
	@Header("Cache-Control", "no-store")
	verify(@Param("code") code: string, @Req() req: Request): Promise<DocumentVerificationResult> {
		return this.service.verify(code, req, channelOf(req), methodOf(req))
	}
}

import { BadRequestException, Controller, HttpCode, Post, Req, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { DocusignConnectService } from "./docusign-connect.service"

/**
 * Public endpoint for DocuSign Connect (DS-HOOK-1).
 *
 * Anonymous by necessity — DocuSign carries no QLegal session — so the HMAC is
 * the only thing standing between this and the open internet, and it is checked
 * before the body is parsed.
 *
 * The raw bytes are required: re-serialising the JSON changes whitespace and key
 * order, and the signature would never match again. `req.rawBody` is captured
 * globally in app.config.ts for exactly this.
 */
@Controller({ path: "docusign/connect", version: "1" })
@AllowAnonymous()
export class DocusignConnectController {
	constructor(private readonly connect: DocusignConnectService) {}

	@Post("webhook")
	@HttpCode(204)
	async receive(@Req() req: Request, @Res() res: Response): Promise<void> {
		const raw = req.rawBody
		if (!raw) {
			throw new BadRequestException("Missing raw body for signature verification")
		}

		this.connect.assertValidSignature(req.headers as Record<string, unknown>, raw)

		let json: unknown
		try {
			json = JSON.parse(raw.toString("utf8")) as unknown
		} catch {
			throw new BadRequestException("Invalid JSON")
		}

		// Acknowledge before the work: DocuSign retries on a slow or failed response,
		// and a retry storm is worse than a delivery applied a moment late. The handler
		// is idempotent, so a genuine retry costs one extra read.
		res.status(204).send()
		void this.connect.handleVerifiedDelivery(json)
	}
}

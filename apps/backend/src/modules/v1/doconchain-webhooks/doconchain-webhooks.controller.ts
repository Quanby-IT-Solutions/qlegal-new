import { BadRequestException, Controller, HttpCode, Post, Req, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { DoconchainWebhooksService } from "./doconchain-webhooks.service"

@Controller({ path: "doconchain", version: "1" })
@AllowAnonymous()
export class DoconchainWebhooksController {
	constructor(private readonly webhook: DoconchainWebhooksService) {}

	@Post("webhook")
	@HttpCode(204)
	async receive(@Req() req: Request, @Res() res: Response): Promise<void> {
		const raw = req.rawBody
		if (!raw) {
			throw new BadRequestException("Missing raw body for signature verification")
		}

		const headers = req.headers as Record<string, unknown>
		this.webhook.assertValidSignature(headers, raw)

		let json: unknown
		try {
			json = JSON.parse(raw.toString("utf8")) as unknown
		} catch {
			throw new BadRequestException("Invalid JSON")
		}

		await this.webhook.handleVerifiedJsonPayload(json, headers)
		res.status(204).send()
	}
}

import { BadRequestException, Controller, HttpCode, Logger, Post, Req, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { scheduleHyperbotKycForward } from "./hyperbot-kyc-forward"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"

@Controller({ path: "onboarding/hyperverge", version: "1" })
@AllowAnonymous()
export class HypervergeWebhookController {
	private readonly log = new Logger(HypervergeWebhookController.name)

	constructor(private readonly webhook: HypervergeWebhookService) {}

	@Post("webhook")
	@HttpCode(204)
	async receive(@Req() req: Request, @Res() res: Response): Promise<void> {
		const raw = req.rawBody
		if (!raw) {
			throw new BadRequestException("Missing raw body for signature verification")
		}

		let json: unknown
		try {
			json = JSON.parse(raw.toString("utf8")) as unknown
		} catch {
			throw new BadRequestException("Invalid JSON")
		}

		this.webhook.assertValidSignature(req.headers as Record<string, unknown>, raw, json)

		await this.webhook.handleVerifiedJsonPayload(json, { deferSideEffects: true })
		try {
			scheduleHyperbotKycForward(json)
		} catch (error) {
			const message = error instanceof Error ? error.message : "unknown error"
			this.log.error(
				`Hyper Bot KYC forward was not scheduled: ${message.replace(/Bearer\s+\S+/gi, "Bearer [redacted]")}`
			)
		}
		res.status(204).send()
	}
}

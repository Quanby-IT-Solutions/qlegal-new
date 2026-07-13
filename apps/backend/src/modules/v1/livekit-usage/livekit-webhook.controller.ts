import { BadRequestException, Controller, HttpCode, Post, Req, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { LivekitWebhookService } from "./livekit-webhook.service"

@Controller({ path: "livekit", version: "1" })
@AllowAnonymous()
export class LivekitWebhookController {
	constructor(private readonly webhook: LivekitWebhookService) {}

	/** LiveKit Cloud webhooks — participant/room/egress metering */
	@Post("webhook")
	@HttpCode(204)
	async receive(@Req() req: Request, @Res() res: Response): Promise<void> {
		const raw = req.rawBody
		if (!raw) {
			throw new BadRequestException("Missing raw body for LiveKit webhook")
		}

		await this.webhook.handleRawWebhook(req.headers as Record<string, unknown>, raw)
		res.status(204).send()
	}
}

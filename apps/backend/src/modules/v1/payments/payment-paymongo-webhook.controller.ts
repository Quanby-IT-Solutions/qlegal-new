import { BadRequestException, Controller, HttpCode, Post, Req, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { PaymentPaymongoWebhookService } from "./payment-paymongo-webhook.service"

@Controller({ path: "payments/paymongo", version: "1" })
@AllowAnonymous()
export class PaymentPaymongoWebhookController {
	constructor(private readonly webhook: PaymentPaymongoWebhookService) {}

	/** PayMongo webhook — register URL: /api/v1/payments/paymongo/webhook */
	@Post("webhook")
	@HttpCode(200)
	async receive(@Req() req: Request, @Res() res: Response): Promise<void> {
		const raw = req.rawBody
		if (!raw) {
			throw new BadRequestException("Missing raw body for PayMongo signature verification")
		}

		await this.webhook.handleRawWebhook(req.headers as Record<string, unknown>, raw)
		res.status(200).json({ received: true })
	}
}

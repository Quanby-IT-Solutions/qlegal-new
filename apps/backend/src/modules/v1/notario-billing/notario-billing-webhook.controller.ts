import { Controller, HttpCode, Logger, Post, Req, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { NotarioBillingService } from "./notario-billing.service"

/**
 * Receives invoice events from billing.notario.ph (`invoice.issued`, optional `invoice.reminder`).
 * Day-3 / day-6 reminder emails are owned by Billing — this endpoint stores/upserts only.
 * Register as NOTARIO_WEBHOOK_URL, e.g. https://notario.ph/api/v1/webhooks/notario-billing
 */
@Controller({ path: "webhooks/notario-billing", version: "1" })
@AllowAnonymous()
export class NotarioBillingWebhookController {
	private readonly log = new Logger(NotarioBillingWebhookController.name)

	constructor(private readonly billing: NotarioBillingService) {}

	@Post()
	@HttpCode(200)
	async receive(@Req() req: Request, @Res() res: Response): Promise<void> {
		const raw = req.rawBody
		if (!raw) {
			res
				.status(400)
				.json({ success: false, message: "Missing raw body for signature verification" })
			return
		}

		try {
			this.billing.assertValidSignature(req.headers as Record<string, unknown>, raw)
		} catch (error) {
			const status =
				(error as { status?: number; getStatus?: () => number }).status ??
				(error as { getStatus?: () => number }).getStatus?.() ??
				401
			const message = error instanceof Error ? error.message : "Unauthorized"
			this.log.warn(`Notario billing webhook rejected: ${message}`)
			res.status(typeof status === "number" ? status : 401).json({ success: false, message })
			return
		}

		let json: unknown
		try {
			json = JSON.parse(raw.toString("utf8")) as unknown
		} catch {
			res.status(400).json({ success: false, message: "Invalid JSON" })
			return
		}

		try {
			const result = await this.billing.handleVerifiedWebhook(json)
			res.status(200).json({
				success: true,
				duplicate: result.duplicate,
				invoiceNumber: result.invoiceNumber,
			})
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			this.log.warn(`Notario billing webhook failed: ${message}`)
			const status =
				typeof (error as { getStatus?: () => number }).getStatus === "function"
					? (error as { getStatus: () => number }).getStatus()
					: 400
			res.status(status).json({ success: false, message })
		}
	}
}

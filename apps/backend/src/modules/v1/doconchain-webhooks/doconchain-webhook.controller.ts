import { BadRequestException, Controller, HttpCode, Logger, Post, Req, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { DoconchainWebhookService } from "./doconchain-webhook.service"

/** Header and body key names only (never values) so rejected deliveries reveal DocOnChain's format. */
function describeRejectedDelivery(req: Request): string {
	const headerNames = Object.keys(req.headers).sort().join(",")
	let bodyKeys = "unparsed"
	try {
		const json = JSON.parse(req.rawBody?.toString("utf8") ?? "") as unknown
		if (json && typeof json === "object") {
			const root = json as Record<string, unknown>
			const data = root.data
			bodyKeys = `[${Object.keys(root).join(",")}]`
			if (data && typeof data === "object") {
				bodyKeys += ` data=[${Object.keys(data as Record<string, unknown>).join(",")}]`
			}
		}
	} catch {
		/* keep "unparsed" */
	}
	return `headers=[${headerNames}] body=${bodyKeys}`
}

@Controller({ path: "doconchain", version: "1" })
@AllowAnonymous()
export class DoconchainWebhookController {
	private readonly log = new Logger(DoconchainWebhookController.name)

	constructor(private readonly webhook: DoconchainWebhookService) {}

	/**
	 * DocOnChain outbound webhooks (`project.completed` / `signed` / `validated`, plus Start and Finish).
	 * Register via `POST {{host}}/api/v2/webhooks` with this public URL.
	 */
	@Post("webhook")
	@HttpCode(204)
	async receive(@Req() req: Request, @Res() res: Response): Promise<void> {
		const raw = req.rawBody
		this.log.log(`[DC-WEBHOOK] received bytes=${raw?.length ?? 0} ${describeRejectedDelivery(req)}`)
		if (!raw) {
			throw new BadRequestException("Missing raw body for signature verification")
		}

		try {
			this.webhook.assertValidSignature(req.headers as Record<string, unknown>, raw)

			let json: unknown
			try {
				json = JSON.parse(raw.toString("utf8")) as unknown
			} catch {
				throw new BadRequestException("Invalid JSON")
			}

			await this.webhook.handleVerifiedJsonPayload(json, req.headers as Record<string, unknown>)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`[DC-WEBHOOK] rejected (${msg}) ${describeRejectedDelivery(req)}`)
			throw e
		}
		res.status(204).send()
	}
}

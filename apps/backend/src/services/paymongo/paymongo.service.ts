import { Injectable, Logger } from "@nestjs/common"

import {
	createPaymongoCheckoutSession,
	type CreatePaymongoCheckoutSessionInput,
} from "./paymongo-checkout-session"
import { createPaymongoPaymentLink, type CreatePaymongoPaymentLinkInput } from "./paymongo-payment-link"
import {
	parsePaymongoWebhookEvent,
	verifyPaymongoWebhookSignature,
	type PaymongoWebhookEvent,
} from "./paymongo-webhook"
import { paymongoConfigured, paymongoWebhookConfigured } from "./paymongo.client"

@Injectable()
export class PaymongoService {
	private readonly log = new Logger(PaymongoService.name)

	isConfigured(): boolean {
		return paymongoConfigured()
	}

	isWebhookConfigured(): boolean {
		return paymongoWebhookConfigured()
	}

	async createPaymentLink(input: CreatePaymongoPaymentLinkInput) {
		if (!this.isConfigured()) {
			throw new Error("PayMongo is not configured on this server")
		}
		this.log.debug(
			`Creating PayMongo payment link amountPhp=${input.amountPhp} description=${input.description.slice(0, 40)}`
		)
		return createPaymongoPaymentLink(input)
	}

	async createCheckoutSession(input: CreatePaymongoCheckoutSessionInput) {
		if (!this.isConfigured()) {
			throw new Error("PayMongo is not configured on this server")
		}
		this.log.debug(
			`Creating PayMongo checkout session amountPhp=${input.amountPhp} methods=${(input.paymentMethodTypes ?? ["card"]).join(",")}`
		)
		return createPaymongoCheckoutSession(input)
	}

	assertValidWebhookSignature(headers: Record<string, unknown>, rawBody: Buffer): boolean {
		if (!this.isWebhookConfigured()) return false
		return verifyPaymongoWebhookSignature(headers, rawBody)
	}

	parseWebhookEvent(json: unknown): PaymongoWebhookEvent {
		return parsePaymongoWebhookEvent(json)
	}
}

import { Injectable, Logger } from "@nestjs/common"

import {
	createPaymongoCheckoutSession,
	type CreatePaymongoCheckoutSessionInput,
} from "./paymongo-checkout-session"
import { createPaymongoPaymentLink, type CreatePaymongoPaymentLinkInput } from "./paymongo-payment-link"
import {
	retrievePaymongoCheckoutSession,
	type PaymongoCheckoutPaidRemote,
} from "./paymongo-retrieve-checkout"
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
			`Creating PayMongo checkout session amountPhp=${input.amountPhp} methods=${(input.paymentMethodTypes ?? ["card", "qrph"]).join(",")}`
		)
		return createPaymongoCheckoutSession(input)
	}

	/** Returns paid remote details when the Hosted Checkout session is already paid. */
	async retrievePaidCheckoutSession(
		checkoutSessionId: string,
		childAccountId?: string | null
	): Promise<PaymongoCheckoutPaidRemote | null> {
		if (!this.isConfigured()) return null
		return retrievePaymongoCheckoutSession(checkoutSessionId, childAccountId)
	}

	assertValidWebhookSignature(
		headers: Record<string, unknown>,
		rawBody: Buffer,
		extraSecrets: readonly string[] = []
	): boolean {
		if (!this.isWebhookConfigured() && extraSecrets.length === 0) return false
		return verifyPaymongoWebhookSignature(headers, rawBody, extraSecrets)
	}

	parseWebhookEvent(json: unknown): PaymongoWebhookEvent {
		return parsePaymongoWebhookEvent(json)
	}
}

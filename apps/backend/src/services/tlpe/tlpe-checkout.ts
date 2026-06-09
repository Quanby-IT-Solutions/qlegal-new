import { env } from "@/config/env.config"

import type { TlpeCustomerInput } from "./tlpe-customer-mapper"
import { signTlpeJwt } from "./tlpe-jwt"
import { fetchTlpePaymentOptions, pickTlpePaymentOption, tlpePreferredPaymentOptionCode } from "./tlpe-options"
import { buildTlpeTransactionPayload } from "./tlpe-payload"
import { tlpeRequest, tlpeSecret } from "./tlpe.client"

export interface CreateTlpeCheckoutInput {
	amountPhp: number
	transactionId: string
	description: string
	customer: TlpeCustomerInput
}

export interface TlpeCheckoutResult {
	link: string
	transactionId: string
	tlpeTransactionId: string | null
}

interface TlpeCheckoutApiResponse {
	data?: {
		transaction_id?: string
		payment_url?: string
		status_code?: string
		status_description?: string
	}
}

/**
 * Checkout integration — POST /checkout with signed JWT payload.
 * ([docs](https://developers.tlpe.io/post-payment-checkout/))
 */
export async function createTlpeCheckout(input: CreateTlpeCheckoutInput): Promise<TlpeCheckoutResult> {
	const options = await fetchTlpePaymentOptions()
	const option = pickTlpePaymentOption(options, tlpePreferredPaymentOptionCode())
	if (!option) {
		throw new Error(
			"TLPE returned no payment options. Confirm credentials, IP whitelist, and TLPE_PAYMENT_OPTION_CODE."
		)
	}

	const callbackUrl = env.TLPE_CALLBACK_URL?.trim() || undefined
	const jwtPayload = buildTlpeTransactionPayload({
		amountPhp: input.amountPhp,
		transactionId: input.transactionId,
		description: input.description,
		customer: input.customer,
		paymentOptionCode: option.code,
		callbackUrl,
		notifyUser: false,
	})

	const payload = signTlpeJwt(jwtPayload, tlpeSecret())
	const data = await tlpeRequest<TlpeCheckoutApiResponse>("/checkout", {
		method: "POST",
		body: JSON.stringify({ payload }),
	})

	const link = typeof data.data?.payment_url === "string" ? data.data.payment_url.trim() : ""
	if (!link) {
		const code = data.data?.status_code ?? "unknown"
		const desc = data.data?.status_description ?? "missing payment_url"
		throw new Error(`TLPE checkout failed (${code}): ${desc}`)
	}

	const tlpeTransactionId =
		typeof data.data?.transaction_id === "string" ? data.data.transaction_id.trim() : null

	return {
		link,
		transactionId: input.transactionId,
		tlpeTransactionId,
	}
}

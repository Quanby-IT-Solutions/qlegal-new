import { env } from "@/config/env.config"

import { tlpeBrandUnavailableMessage } from "./tlpe-brand-availability"
import type { TlpeCustomerInput } from "./tlpe-customer-mapper"
import { resolveTlpeSigningAlgorithm, signTlpeJwt } from "./tlpe-jwt"
import { resolveTlpePaymentOption } from "./tlpe-options"
import { buildTlpeCheckoutJwtPayload, buildTlpeTransactionPayload } from "./tlpe-payload"
import { extractTlpeTransactionIdFromCheckoutUrl } from "./tlpe-sync-transaction-ids"
import { tlpeApiBaseUrl, tlpeRequest, tlpeSecret } from "./tlpe.client"

export interface CreateTlpeCheckoutInput {
	amountPhp: number
	transactionId: string
	description: string
	customer: TlpeCustomerInput
	/** TLPE payment option code from GET /options; overrides env default. */
	paymentOptionCode?: string
	/** Browser return URL after hosted checkout (overrides TLPE_CALLBACK_URL). */
	callbackUrl?: string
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
export async function createTlpeCheckout(
	input: CreateTlpeCheckoutInput
): Promise<TlpeCheckoutResult> {
	const option = input.paymentOptionCode?.trim()
		? await resolveTlpePaymentOption(input.paymentOptionCode)
		: await resolveTlpePaymentOption()
	if (!option) {
		throw new Error(
			"TLPE returned no payment options. Confirm credentials, IP whitelist, and TLPE_PAYMENT_OPTION_CODE."
		)
	}

	const callbackUrl = input.callbackUrl?.trim() || env.TLPE_CALLBACK_URL?.trim() || undefined
	const transactionPayload = buildTlpeTransactionPayload({
		amountPhp: input.amountPhp,
		transactionId: input.transactionId,
		description: input.description,
		customer: input.customer,
		paymentOptionCode: option.code,
		callbackUrl,
		notifyUser: false,
	})

	const secret = tlpeSecret()
	const apiUrl = tlpeApiBaseUrl()
	const jwtPayload = buildTlpeCheckoutJwtPayload(transactionPayload.data)
	const payload = signTlpeJwt(jwtPayload, secret, {
		algorithm: resolveTlpeSigningAlgorithm(secret, apiUrl),
	})
	const data = await tlpeRequest<TlpeCheckoutApiResponse>("/checkout", {
		method: "POST",
		body: JSON.stringify({ payload }),
	})

	const link = typeof data.data?.payment_url === "string" ? data.data.payment_url.trim() : ""
	if (!link) {
		const code = data.data?.status_code ?? "unknown"
		const desc = data.data?.status_description ?? "missing payment_url"
		const brandLabel = input.paymentOptionCode?.trim() || option.value
		if (code === "ER.02.00") {
			throw new Error(tlpeBrandUnavailableMessage(brandLabel))
		}
		throw new Error(`TLPE checkout failed (${code}): ${desc}`)
	}

	const tlpeTransactionId =
		typeof data.data?.transaction_id === "string"
			? data.data.transaction_id.trim()
			: typeof (data as { transaction_id?: unknown }).transaction_id === "string"
				? (data as { transaction_id: string }).transaction_id.trim()
				: null

	return {
		link,
		transactionId: input.transactionId,
		tlpeTransactionId: tlpeTransactionId || extractTlpeTransactionIdFromCheckoutUrl(link),
	}
}

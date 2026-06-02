import { env } from "@/config/env.config"

import { mapToTlpeCustomer, type TlpeCustomerInput } from "./tlpe-customer-mapper"
import { signTlpeJwt } from "./tlpe-jwt"
import { tlpePaymentLinkUrl, tlpeSecret } from "./tlpe.client"

export interface CreateEasyPaymentLinkInput {
	amountPhp: number
	transactionId: string
	description: string
	customer: TlpeCustomerInput
	/** Processing / convenience fee passed to TLPE (PHP, string per API). */
	convenienceFixedFeePhp?: number
}

export interface EasyPaymentLinkResult {
	link: string
	transactionId: string
}

interface EasyPaymentLinkApiResponse {
	link?: string
}

/**
 * Create a dynamic Easy Payment Link ([docs](https://developers.tlpe.io/easy-payment-link/)).
 * Returns hosted payment URL for QRPH / card checkout.
 */
export async function createEasyPaymentLink(
	input: CreateEasyPaymentLinkInput
): Promise<EasyPaymentLinkResult> {
	const paymentLinkUrl = tlpePaymentLinkUrl()
	const secret = tlpeSecret()
	const customer = mapToTlpeCustomer(input.customer)

	const callbackUrl = env.TLPE_CALLBACK_URL?.trim() || undefined
	const amountStr = String(Math.max(1, Math.floor(input.amountPhp)))

	const jwtPayload: Record<string, unknown> = {
		transaction_id: input.transactionId,
		amount: amountStr,
		currency: "PHP",
		description: input.description.slice(0, 200),
		customer,
		...(input.convenienceFixedFeePhp != null && input.convenienceFixedFeePhp > 0
			? { convenienceFixedFee: String(Math.floor(input.convenienceFixedFeePhp)) }
			: {}),
		...(callbackUrl ? { callback_url: callbackUrl } : {}),
	}

	const key = signTlpeJwt(jwtPayload, secret)
	const body = JSON.stringify({ key, customer })

	const response = await fetch(paymentLinkUrl, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body,
	})

	if (!response.ok) {
		const errorText = await response.text()
		throw new Error(
			`TLPE Easy Payment Link error: ${response.status} ${response.statusText} - ${errorText}`
		)
	}

	const data = (await response.json()) as EasyPaymentLinkApiResponse
	const link = typeof data.link === "string" ? data.link.trim() : ""
	if (!link) {
		throw new Error("TLPE Easy Payment Link response missing link")
	}

	return { link, transactionId: input.transactionId }
}

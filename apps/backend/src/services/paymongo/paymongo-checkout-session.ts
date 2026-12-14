import { PaymongoApiError, paymongoAccountHeaders } from "./paymongo-accounts"
import {
	PAYMONGO_REQUEST_TIMEOUT_MS,
	paymongoApiBaseUrl,
	paymongoAuthorizationHeader,
} from "./paymongo.client"

/** Methods shown on PayMongo Hosted Checkout (must also be enabled in the dashboard). */
export const PAYMONGO_QUOTE_PAYMENT_METHOD_TYPES = ["card", "qrph"] as const

export type CreatePaymongoCheckoutSessionInput = {
	amountPhp: number
	description: string
	successUrl: string
	cancelUrl: string
	/** Our payment_intents.id — stored as reference + metadata for webhooks. */
	paymentIntentId: string
	appointmentId?: string | null
	paymentMethodTypes?: readonly string[]
	/** ENP's PayMongo child account (org_…). Sent as Account-ID so funds settle there. */
	childAccountId?: string | null
}

export type PaymongoCheckoutSessionResult = {
	id: string
	url: string
	amountCentavos: number
}

type PaymongoCheckoutSessionResponse = {
	data?: {
		id?: string
		attributes?: {
			checkout_url?: string
			line_items?: Array<{ amount?: number }>
		}
	}
	errors?: Array<{ detail?: string; code?: string }>
}

function phpToCentavos(amountPhp: number): number {
	return Math.max(100, Math.round(Math.floor(amountPhp) * 100))
}

/**
 * Hosted Checkout with explicit payment methods (card first).
 * @see https://docs.paymongo.com/docs/payment-channels-hosted-checkout
 */
export async function createPaymongoCheckoutSession(
	input: CreatePaymongoCheckoutSessionInput
): Promise<PaymongoCheckoutSessionResult> {
	const amountCentavos = phpToCentavos(input.amountPhp)
	const methods = [...(input.paymentMethodTypes ?? PAYMONGO_QUOTE_PAYMENT_METHOD_TYPES)]
	const body = {
		data: {
			attributes: {
				send_email_receipt: true,
				show_description: true,
				show_line_items: true,
				description: input.description.slice(0, 255),
				line_items: [
					{
						currency: "PHP",
						amount: amountCentavos,
						name: input.description.slice(0, 100) || "Quote payment",
						quantity: 1,
					},
				],
				payment_method_types: methods,
				success_url: input.successUrl,
				cancel_url: input.cancelUrl,
				reference_number: input.paymentIntentId.slice(0, 100),
				metadata: {
					payment_intent_id: input.paymentIntentId,
					appointment_id: input.appointmentId ?? "",
				},
			},
		},
	}

	let response: Response
	try {
		response = await fetch(`${paymongoApiBaseUrl()}/v1/checkout_sessions`, {
			method: "POST",
			headers: {
				Authorization: paymongoAuthorizationHeader(),
				"Content-Type": "application/json",
				Accept: "application/json",
				...paymongoAccountHeaders(input.childAccountId),
			},
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(PAYMONGO_REQUEST_TIMEOUT_MS),
		})
	} catch (e) {
		if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
			throw new Error(
				`PayMongo checkout session request timed out after ${PAYMONGO_REQUEST_TIMEOUT_MS}ms`
			)
		}
		throw e
	}

	const text = await response.text()
	let json: PaymongoCheckoutSessionResponse = {}
	try {
		json = text ? (JSON.parse(text) as PaymongoCheckoutSessionResponse) : {}
	} catch {
		throw new Error(`PayMongo checkout session error: ${response.status} (invalid JSON)`)
	}

	if (!response.ok) {
		const detail =
			json.errors?.map(err => err.detail || err.code).filter(Boolean).join("; ") ||
			text.slice(0, 300)
		const child = input.childAccountId?.trim()
		const rejected =
			Boolean(child) &&
			(response.status === 401 ||
				response.status === 403 ||
				response.status === 404 ||
				/account-id|child account|not authori[sz]ed|authori[sz]ation/i.test(detail))
		throw new PaymongoApiError(
			`PayMongo checkout session error: ${response.status} — ${detail}`,
			response.status,
			detail,
			rejected
		)
	}

	const id = (json.data?.id || "").trim()
	const url = (json.data?.attributes?.checkout_url || "").trim()
	if (!id || !url) {
		throw new Error("PayMongo checkout session response missing id or checkout_url")
	}

	return { id, url, amountCentavos }
}

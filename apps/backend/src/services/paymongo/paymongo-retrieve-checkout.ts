import { paymongoAccountHeaders } from "./paymongo-accounts"
import {
	PAYMONGO_REQUEST_TIMEOUT_MS,
	paymongoApiBaseUrl,
	paymongoAuthorizationHeader,
} from "./paymongo.client"

export type PaymongoCheckoutPaidRemote = {
	checkoutSessionId: string
	paymentId: string
	amountCentavos: number | null
	paid: true
}

type PaymongoCheckoutRetrieveResponse = {
	data?: {
		id?: string
		attributes?: {
			status?: string
			payments?: Array<{
				id?: string
				attributes?: { status?: string; amount?: number }
			}>
			metadata?: Record<string, unknown>
			reference_number?: string
		}
	}
	errors?: Array<{ detail?: string; code?: string }>
}

/**
 * GET /v1/checkout_sessions/:id — rollback when webhooks are delayed/missed.
 * @see https://developers.paymongo.com/reference/retrieve-a-checkout
 */
export async function retrievePaymongoCheckoutSession(
	checkoutSessionId: string,
	/** Child account the checkout was created on (stored on the intent), if any. */
	childAccountId?: string | null
): Promise<PaymongoCheckoutPaidRemote | null> {
	const id = checkoutSessionId.trim()
	if (!id.startsWith("cs_")) return null

	let response: Response
	try {
		response = await fetch(`${paymongoApiBaseUrl()}/v1/checkout_sessions/${encodeURIComponent(id)}`, {
			method: "GET",
			headers: {
				Authorization: paymongoAuthorizationHeader(),
				Accept: "application/json",
				...paymongoAccountHeaders(childAccountId),
			},
			signal: AbortSignal.timeout(PAYMONGO_REQUEST_TIMEOUT_MS),
		})
	} catch (e) {
		if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
			throw new Error(
				`PayMongo retrieve checkout timed out after ${PAYMONGO_REQUEST_TIMEOUT_MS}ms`
			)
		}
		throw e
	}

	const text = await response.text()
	let json: PaymongoCheckoutRetrieveResponse = {}
	try {
		json = text ? (JSON.parse(text) as PaymongoCheckoutRetrieveResponse) : {}
	} catch {
		throw new Error(`PayMongo retrieve checkout error: ${response.status} (invalid JSON)`)
	}

	if (!response.ok) {
		const detail =
			json.errors?.map(err => err.detail || err.code).filter(Boolean).join("; ") ||
			text.slice(0, 300)
		throw new Error(`PayMongo retrieve checkout error: ${response.status} — ${detail}`)
	}

	const attrs = json.data?.attributes
	const payments = Array.isArray(attrs?.payments) ? attrs.payments : []
	const paidPayment = payments.find(p => {
		const status = (p?.attributes?.status ?? "").toLowerCase()
		return Boolean(p?.id) && (status === "paid" || status === "succeeded")
	})
	const sessionPaid = (attrs?.status ?? "").toLowerCase() === "paid"
	if (!paidPayment?.id && !sessionPaid) return null

	const paymentId =
		(typeof paidPayment?.id === "string" && paidPayment.id) ||
		`cs_paid:${id}`
	const amountCentavos =
		typeof paidPayment?.attributes?.amount === "number" ? paidPayment.attributes.amount : null

	return {
		checkoutSessionId: id,
		paymentId,
		amountCentavos,
		paid: true,
	}
}

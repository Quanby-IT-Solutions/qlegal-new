import {
	PAYMONGO_REQUEST_TIMEOUT_MS,
	paymongoApiBaseUrl,
	paymongoAuthorizationHeader,
} from "./paymongo.client"

export type CreatePaymongoPaymentLinkInput = {
	/** Amount in whole PHP (converted to centavos for PayMongo). */
	amountPhp: number
	description: string
	/** Internal note / remarks (not shown to customer). */
	remarks?: string
	/** Custom metadata; include payment_intent_id for webhook matching. */
	metadata?: Record<string, string>
}

export type PaymongoPaymentLinkResult = {
	id: string
	url: string
	referenceNumber: string | null
	amountCentavos: number
}

type PaymongoPaymentLinkResponse = {
	data?: {
		id?: string
		url?: string
		reference_number?: string
		amount?: number
		attributes?: {
			id?: string
			url?: string
			reference_number?: string
			amount?: number
		}
	}
	errors?: Array<{ detail?: string; code?: string }>
}

function phpToCentavos(amountPhp: number): number {
	return Math.max(100, Math.round(Math.floor(amountPhp) * 100))
}

/**
 * Create a hosted Payment Link ([docs](https://docs.paymongo.com/reference/payment-links)).
 * Uses the platform PayMongo account — no ENP connected wallet required.
 */
export async function createPaymongoPaymentLink(
	input: CreatePaymongoPaymentLinkInput
): Promise<PaymongoPaymentLinkResult> {
	const amountCentavos = phpToCentavos(input.amountPhp)
	const body = {
		amount: amountCentavos,
		currency: "PHP",
		description: input.description.slice(0, 255),
		remarks: input.remarks?.slice(0, 255),
		metadata: input.metadata ?? {},
		restrictions: {
			completed_sessions: { limit: 1 },
		},
	}

	let response: Response
	try {
		response = await fetch(`${paymongoApiBaseUrl()}/v1/payment_links`, {
			method: "POST",
			headers: {
				Authorization: paymongoAuthorizationHeader(),
				"Content-Type": "application/json",
				Accept: "application/json",
			},
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(PAYMONGO_REQUEST_TIMEOUT_MS),
		})
	} catch (e) {
		if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
			throw new Error(`PayMongo payment link request timed out after ${PAYMONGO_REQUEST_TIMEOUT_MS}ms`)
		}
		throw e
	}

	const text = await response.text()
	let json: PaymongoPaymentLinkResponse = {}
	try {
		json = text ? (JSON.parse(text) as PaymongoPaymentLinkResponse) : {}
	} catch {
		throw new Error(`PayMongo payment link error: ${response.status} (invalid JSON)`)
	}

	if (!response.ok) {
		const detail =
			json.errors?.map(err => err.detail || err.code).filter(Boolean).join("; ") || text.slice(0, 300)
		throw new Error(`PayMongo payment link error: ${response.status} — ${detail}`)
	}

	const data = json.data
	const attrs = data?.attributes
	const id = (data?.id || attrs?.id || "").trim()
	const url = (data?.url || attrs?.url || "").trim()
	const referenceNumber = (data?.reference_number || attrs?.reference_number || "").trim() || null
	const amount = data?.amount ?? attrs?.amount ?? amountCentavos

	if (!id || !url) {
		throw new Error("PayMongo payment link response missing id or url")
	}

	return {
		id,
		url,
		referenceNumber,
		amountCentavos: typeof amount === "number" ? amount : amountCentavos,
	}
}

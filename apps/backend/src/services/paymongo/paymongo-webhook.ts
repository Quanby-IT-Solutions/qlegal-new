import { createHmac, timingSafeEqual } from "node:crypto"

import { paymongoWebhookSecret } from "./paymongo.client"

/**
 * Verify `Paymongo-Signature` header.
 * Format: `t=<timestamp>,te=<test_sig>,li=<live_sig>`
 * Signed payload: `${t}.${rawBody}` with HMAC-SHA256 of the webhook secret.
 */
export function verifyPaymongoWebhookSignature(
	headers: Record<string, unknown>,
	rawBody: Buffer
): boolean {
	const headerVal =
		headers["paymongo-signature"] ??
		headers["Paymongo-Signature"] ??
		headers["PAYMONGO-SIGNATURE"]
	if (typeof headerVal !== "string" || !headerVal.trim()) return false

	const parts = Object.fromEntries(
		headerVal.split(",").map(part => {
			const [key, ...rest] = part.trim().split("=")
			return [key?.trim() ?? "", rest.join("=").trim()]
		})
	) as Record<string, string>

	const timestamp = parts.t
	const testSig = parts.te || ""
	const liveSig = parts.li || ""
	if (!timestamp || (!testSig && !liveSig)) return false

	const secret = paymongoWebhookSecret()
	const signedPayload = `${timestamp}.${rawBody.toString("utf8")}`
	const expected = createHmac("sha256", secret).update(signedPayload).digest("hex")

	const candidates = [testSig, liveSig].filter(Boolean)
	return candidates.some(sig => {
		const a = Buffer.from(expected, "utf8")
		const b = Buffer.from(sig, "utf8")
		return a.length === b.length && timingSafeEqual(a, b)
	})
}

export type PaymongoWebhookEvent = {
	type: string | null
	paymentIntentId: string | null
	paymongoLinkId: string | null
	paymongoPaymentId: string | null
	amountCentavos: number | null
	livemode: boolean | null
}

/**
 * Extract fulfillment fields from `link.payment.paid` (and compatible) webhook payloads.
 */
export function parsePaymongoWebhookEvent(json: unknown): PaymongoWebhookEvent {
	const root = json as {
		data?: {
			attributes?: {
				type?: string
				livemode?: boolean
				data?: {
					id?: string
					attributes?: Record<string, unknown>
				}
			}
		}
	}

	const eventType = root.data?.attributes?.type?.trim() || null
	const livemode =
		typeof root.data?.attributes?.livemode === "boolean" ? root.data.attributes.livemode : null
	const resource = root.data?.attributes?.data
	const attrs =
		resource?.attributes && typeof resource.attributes === "object"
			? resource.attributes
			: ({} as Record<string, unknown>)

	const metadata =
		attrs.metadata && typeof attrs.metadata === "object"
			? (attrs.metadata as Record<string, unknown>)
			: {}

	const referenceNumber =
		typeof attrs.reference_number === "string" ? attrs.reference_number.trim() : ""
	const paymentIntentId =
		(typeof metadata.payment_intent_id === "string" && metadata.payment_intent_id.trim()) ||
		(typeof metadata.paymentIntentId === "string" && metadata.paymentIntentId.trim()) ||
		(referenceNumber || null)

	const resourceId = typeof resource?.id === "string" ? resource.id : null
	const paymongoLinkId =
		(resourceId?.startsWith("link_") || resourceId?.startsWith("cs_") ? resourceId : null) ||
		(typeof attrs.payment_link_id === "string" ? attrs.payment_link_id : null) ||
		(typeof attrs.checkout_session_id === "string" ? attrs.checkout_session_id : null)

	const payments = Array.isArray(attrs.payments) ? attrs.payments : []
	const paidPayment = payments.find(
		(
			p
		): p is {
			id?: string
			attributes?: { status?: string; amount?: number }
		} => Boolean(p && typeof p === "object")
	)
	const paymongoPaymentId =
		(typeof paidPayment?.id === "string" && paidPayment.id) ||
		(typeof attrs.payment_id === "string" ? attrs.payment_id : null)
	// Checkout Session webhooks often omit top-level amount; fall back to the paid payment.
	const amountCentavos =
		(typeof attrs.amount === "number" ? attrs.amount : null) ??
		(typeof paidPayment?.attributes?.amount === "number" ? paidPayment.attributes.amount : null)

	return {
		type: eventType,
		paymentIntentId,
		paymongoLinkId,
		paymongoPaymentId,
		amountCentavos,
		livemode,
	}
}

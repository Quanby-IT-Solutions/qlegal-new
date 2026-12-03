import { externalIntentMetadata } from "@/modules/v1/quote-external-payment/external-quote-payment-state"

/** Providers that may mark a CTC paid after settlement (never cash / billed / waived). */
const ONLINE_SETTLED_PROVIDERS = new Set([
	"esnapped",
	"paymongo",
	"tlpe",
	"hitpay",
	"visa_src",
	"altpaynet",
])

/**
 * RON-188: `paid_ready` requires a succeeded payment that was either confirmed by the
 * originating ENP (external proof) or settled online (AltPayNet / PayMongo / TLPE / …).
 * Cash, billed, and waived never qualify.
 */
export function ctcPaidReadyIntentIsValid(
	intent:
		| {
				id: string
				status: string
				provider: string
				metadata: unknown
		  }
		| null
		| undefined
): intent is {
	id: string
	status: string
	provider: string
	metadata: unknown
} {
	if (!intent || intent.status !== "succeeded") return false
	if (intent.provider === "cash") return false
	if (intent.provider === "external") {
		const meta = externalIntentMetadata(intent)
		return Boolean(meta?.confirmedByUserId)
	}
	return ONLINE_SETTLED_PROVIDERS.has(intent.provider)
}

export const CTC_CASH_ACCEPT_BLOCKED_MESSAGE =
	"A Certified True Copy fee must be paid online or by direct payment to the notary. Cash, billing, and waived acceptance cannot mark it paid."

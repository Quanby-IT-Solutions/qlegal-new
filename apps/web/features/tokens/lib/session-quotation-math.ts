/** Matches backend `MEETING_VAT_BPS` (12%) for quote-preview peso tables. */
export const QUOTATION_VAT_BPS = 1200 as const

function feeFromBps(amountPhp: number, bps: number): number {
	if (amountPhp <= 0 || bps <= 0) return 0
	return Math.round((amountPhp * bps) / 10_000)
}

export type QuotationPesoPreview = {
	notarialFeePhp: number
	qreditsConsumed: number
	qreditsFeePhp: number
	subtotalPhp: number
	/** AltPayNet MDR pass-through when paying online (0 for cash / tokens-only preview). */
	onlineFacilityFeePhp: number
	vatPhp: number
	totalPhp: number
}

/**
 * Quote peso preview: notarial [+ online facility] [+ VAT when the ENP is VAT-registered].
 * Qredits are informational only and never billed to the client.
 * When `onlineFacilityFeePhp` is set, VAT base matches backend card path
 * (subtotal + MDR). A ₱0 notarial fee yields an all-zero client preview, matching
 * backend billing; the ENP is still debited Qredits at session end.
 */
export function computeQuotationPesoPreview(input: {
	notarialFeePhp: number
	qreditsConsumed: number
	/** AltPayNet MDR for the selected TLPE brand; omit/0 for cash or no-facility preview. */
	onlineFacilityFeePhp?: number
	/** False when the quoting ENP is Non-VAT (no VAT line on the client total). */
	vatApplicable?: boolean
}): QuotationPesoPreview {
	const notarialFeePhp = Math.max(0, Math.floor(input.notarialFeePhp))
	const qreditsConsumed = Math.max(0, Math.floor(input.qreditsConsumed))
	// Qredits belong to the ENP (debited from the ENP wallet); the client is never billed for them
	// (PAL-73). `dev` reached the same ₱0 for a free quote by a different route; this is the whole
	// rule rather than the special case.
	const qreditsFeePhp = 0
	const subtotalPhp = notarialFeePhp
	// A ₱0 quote carries no facility fee either: there is nothing to pass a card charge through.
	const onlineFacilityFeePhp =
		notarialFeePhp === 0 ? 0 : Math.max(0, Math.floor(input.onlineFacilityFeePhp ?? 0))
	const vatBase = subtotalPhp + onlineFacilityFeePhp
	const vatPhp = input.vatApplicable === false ? 0 : feeFromBps(vatBase, QUOTATION_VAT_BPS)
	return {
		notarialFeePhp,
		qreditsConsumed,
		qreditsFeePhp,
		subtotalPhp,
		onlineFacilityFeePhp,
		vatPhp,
		totalPhp: vatBase + vatPhp,
	}
}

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
 * Quote peso preview: notarial [+ online facility] + VAT. Qredits are informational only.
 * When `onlineFacilityFeePhp` is set, VAT base matches backend card path
 * (subtotal + MDR).
 */
export function computeQuotationPesoPreview(input: {
	notarialFeePhp: number
	qreditsConsumed: number
	/** AltPayNet MDR for the selected TLPE brand; omit/0 for cash or no-facility preview. */
	onlineFacilityFeePhp?: number
}): QuotationPesoPreview {
	const notarialFeePhp = Math.max(0, Math.floor(input.notarialFeePhp))
	const qreditsConsumed = Math.max(0, Math.floor(input.qreditsConsumed))
	// Qredits belong to the ENP (debited from the ENP wallet); the client is never billed for them.
	const qreditsFeePhp = 0
	const subtotalPhp = notarialFeePhp
	const onlineFacilityFeePhp = Math.max(0, Math.floor(input.onlineFacilityFeePhp ?? 0))
	const vatBase = subtotalPhp + onlineFacilityFeePhp
	const vatPhp = feeFromBps(vatBase, QUOTATION_VAT_BPS)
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

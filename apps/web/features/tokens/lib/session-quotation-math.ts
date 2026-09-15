import { TOKEN_PHP_PER_TOKEN } from "@repo/contracts"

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
	vatPhp: number
	totalPhp: number
}

/** Tokens-path style preview: notarial + Qredit ₱ + VAT (no convenience / MDR). */
export function computeQuotationPesoPreview(input: {
	notarialFeePhp: number
	qreditsConsumed: number
}): QuotationPesoPreview {
	const notarialFeePhp = Math.max(0, Math.floor(input.notarialFeePhp))
	const qreditsConsumed = Math.max(0, Math.floor(input.qreditsConsumed))
	const qreditsFeePhp = qreditsConsumed * TOKEN_PHP_PER_TOKEN
	const subtotalPhp = notarialFeePhp + qreditsFeePhp
	const vatPhp = feeFromBps(subtotalPhp, QUOTATION_VAT_BPS)
	return {
		notarialFeePhp,
		qreditsConsumed,
		qreditsFeePhp,
		subtotalPhp,
		vatPhp,
		totalPhp: subtotalPhp + vatPhp,
	}
}

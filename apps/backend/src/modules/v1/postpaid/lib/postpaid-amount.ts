import { TOKEN_PHP_PER_TOKEN } from "@/modules/v1/tokens/lib/token-purchase"

/** Matches meeting VAT (12%). */
export const POSTPAID_VAT_BPS = 1200 as const

function feeFromBps(amountPhp: number, bps: number): number {
	if (amountPhp <= 0 || bps <= 0) return 0
	return Math.round((amountPhp * bps) / 10_000)
}

/** Net subtotal, 12% VAT, and VAT-inclusive total for a postpaid statement. */
export function computePostpaidStatementAmounts(usageTokens: number): {
	subtotalPhp: number
	vatPhp: number
	amountPhp: number
} {
	const tokens = Math.max(0, Math.floor(Number(usageTokens) || 0))
	const subtotalPhp = tokens * TOKEN_PHP_PER_TOKEN
	const vatPhp = feeFromBps(subtotalPhp, POSTPAID_VAT_BPS)
	return {
		subtotalPhp,
		vatPhp,
		amountPhp: subtotalPhp + vatPhp,
	}
}

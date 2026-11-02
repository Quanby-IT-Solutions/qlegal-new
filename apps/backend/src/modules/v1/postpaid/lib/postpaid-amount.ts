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

const OPEN_LEGACY_VAT_STATUSES = new Set(["pending_issue", "issued", "overdue"])

/**
 * True when an open statement was backfilled as net-only (subtotal = amount, vat = 0)
 * and still needs 12% VAT applied.
 */
export function isLegacyNetOnlyPostpaidStatement(row: {
	status: string
	usageTokens: number
	subtotalPhp: number
	vatPhp: number
	amountPhp: number
}): boolean {
	if (!OPEN_LEGACY_VAT_STATUSES.has(row.status)) return false
	const usageTokens = Math.max(0, Math.floor(Number(row.usageTokens) || 0))
	if (usageTokens <= 0) return false
	const subtotalPhp = Math.max(0, Math.floor(Number(row.subtotalPhp) || 0))
	const vatPhp = Math.max(0, Math.floor(Number(row.vatPhp) || 0))
	const amountPhp = Math.max(0, Math.floor(Number(row.amountPhp) || 0))
	return vatPhp === 0 && amountPhp === subtotalPhp && amountPhp > 0
}

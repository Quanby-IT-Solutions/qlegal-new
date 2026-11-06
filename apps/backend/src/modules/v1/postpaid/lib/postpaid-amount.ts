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

/**
 * Pesos carried from a prior open statement (e.g. unpaid VAT shortfall after a partial
 * bank payment). Stored on `metadata.priorPeriodCarryover.amountPhp` so usage recompute
 * does not drop the adjustment.
 */
export function priorPeriodCarryoverPhp(
	metadata: Record<string, unknown> | null | undefined
): number {
	const raw = metadata?.priorPeriodCarryover
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return 0
	const amount = Number((raw as { amountPhp?: unknown }).amountPhp)
	if (!Number.isFinite(amount)) return 0
	return Math.max(0, Math.floor(amount))
}

/** Add stamped prior-period carryover pesos onto usage-based statement amounts. */
export function withPriorPeriodCarryover(
	amounts: { subtotalPhp: number; vatPhp: number; amountPhp: number },
	metadata: Record<string, unknown> | null | undefined
): { subtotalPhp: number; vatPhp: number; amountPhp: number } {
	const carry = priorPeriodCarryoverPhp(metadata)
	if (carry <= 0) return amounts
	return {
		...amounts,
		amountPhp: amounts.amountPhp + carry,
	}
}

export type PriorPeriodCarryoverView = {
	amountPhp: number
	note: string | null
	period: string | null
	fromStatementId: string | null
	bankReferenceNo: string | null
}

/** Shape `metadata.priorPeriodCarryover` for API / ENP usage views. */
export function priorPeriodCarryoverView(
	metadata: Record<string, unknown> | null | undefined
): PriorPeriodCarryoverView | null {
	const amountPhp = priorPeriodCarryoverPhp(metadata)
	if (amountPhp <= 0) return null
	const raw = metadata?.priorPeriodCarryover
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
	const row = raw as Record<string, unknown>
	return {
		amountPhp,
		note: typeof row.note === "string" && row.note.trim() ? row.note.trim() : null,
		period: typeof row.period === "string" && row.period.trim() ? row.period.trim() : null,
		fromStatementId:
			typeof row.fromStatementId === "string" && row.fromStatementId.trim()
				? row.fromStatementId.trim()
				: null,
		bankReferenceNo:
			typeof row.bankReferenceNo === "string" && row.bankReferenceNo.trim()
				? row.bankReferenceNo.trim()
				: null,
	}
}

const OPEN_LEGACY_VAT_STATUSES = new Set(["pending_issue", "issued", "overdue"])

/**
 * True when an open statement still needs 12% VAT applied.
 * Covers classic net-only backfill (subtotal = amount, vat = 0) and incomplete
 * column backfill (subtotal/vat left at 0 while amount holds the net total).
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
	if (vatPhp !== 0) return false
	const expected = computePostpaidStatementAmounts(usageTokens)
	if (expected.vatPhp <= 0) return false
	return (
		subtotalPhp !== expected.subtotalPhp ||
		amountPhp !== expected.amountPhp ||
		vatPhp !== expected.vatPhp
	)
}

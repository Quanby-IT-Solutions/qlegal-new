import type {
	ClientBillingAccountStatus,
	ClientBillingStatementStatus,
} from "@repo/db/schema"

export type StatementAmounts = {
	totalDuePhp: number
	paymentsPhp: number
}

/** Remaining amount owed on a statement; never negative. */
export function statementBalancePhp(s: StatementAmounts): number {
	return Math.max(0, s.totalDuePhp - s.paymentsPhp)
}

/** Sum of unbilled charge amounts (credits are negative). */
export function sumChargesPhp(charges: ReadonlyArray<{ amountPhp: number }>): number {
	let total = 0
	for (const c of charges) total += c.amountPhp
	return total
}

/**
 * Status after payments or time pass. `void` is terminal; a zero balance is `paid`; otherwise
 * past due is `overdue`, part-paid is `partially_paid`, and untouched is `issued`.
 */
export function deriveStatementStatus(args: {
	current: ClientBillingStatementStatus
	totalDuePhp: number
	paymentsPhp: number
	dueAt: Date
	now: Date
}): ClientBillingStatementStatus {
	if (args.current === "void") return "void"
	if (statementBalancePhp(args) <= 0) return "paid"
	if (args.now.getTime() > args.dueAt.getTime()) return "overdue"
	if (args.paymentsPhp > 0) return "partially_paid"
	return "issued"
}

/**
 * Whether the unbilled charges for a period should become a statement. Net credits (or nothing)
 * stay unbilled so they offset the next month's charges.
 */
export function shouldIssueStatement(unbilledTotalPhp: number, chargeCount: number): boolean {
	return chargeCount > 0 && unbilledTotalPhp > 0
}

export type OpenStatementBalance = {
	status: ClientBillingStatementStatus
	totalDuePhp: number
	paymentsPhp: number
}

/** Unbilled charges plus the balances of every non-void statement. */
export function outstandingPhp(
	unbilledTotalPhp: number,
	statements: ReadonlyArray<OpenStatementBalance>
): number {
	let total = Math.max(0, unbilledTotalPhp)
	for (const s of statements) {
		if (s.status === "void") continue
		total += statementBalancePhp(s)
	}
	return total
}

export type BillingIneligibleReason = "no_account" | "suspended" | "closed" | "overdue" | "over_limit"

/** Why a new quote cannot be billed to this account, or null when it can. */
export function billingIneligibleReason(args: {
	account: { status: ClientBillingAccountStatus; creditLimitPhp: number | null } | null
	hasOverdueStatement: boolean
	outstandingPhp: number
	additionalPhp: number
}): BillingIneligibleReason | null {
	const { account } = args
	if (!account) return "no_account"
	if (account.status === "closed") return "closed"
	if (account.status === "suspended") return "suspended"
	if (args.hasOverdueStatement) return "overdue"
	if (
		account.creditLimitPhp !== null &&
		args.outstandingPhp + Math.max(0, args.additionalPhp) > account.creditLimitPhp
	) {
		return "over_limit"
	}
	return null
}

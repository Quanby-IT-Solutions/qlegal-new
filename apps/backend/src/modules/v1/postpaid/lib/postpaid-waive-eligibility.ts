import type { PostpaidStatementStatus, PostpaidWaiveRequestStatus } from "@repo/contracts"

import { postpaidPeriodContaining } from "./postpaid-period"

/** Statement statuses that still hold unpaid open debt eligible for a row waive. */
const OPEN_UNPAID_STATEMENT_STATUSES = new Set<PostpaidStatementStatus>([
	"pending_issue",
	"issued",
	"overdue",
])

export type PostpaidWaiveEligibilityInput = {
	/** Ledger belongs to the requesting ENP wallet. */
	ownsLedger: boolean
	postpaidTokens: number
	postpaidStatementId: string | null
	statementStatus: PostpaidStatementStatus | null
	statementAmountPaidPhp: number
	/** Latest waive on this ledger row, if any. */
	waiveStatus: PostpaidWaiveRequestStatus | null
	/**
	 * Session/charge billable time (`coalesce(scheduledAt, ledger.createdAt)`).
	 * Used so unbilled prior-month rows cannot request a waive after month-end.
	 */
	billableAt: Date
	/** Clock for the current Manila month gate; defaults to now. */
	now?: Date
	/**
	 * When false, skip the current-month gate (admin decide on an already-pending request).
	 * Defaults to true for new ENP waive requests.
	 */
	requireCurrentMonthUnbilled?: boolean
}

export type PostpaidWaiveEligibility = {
	canRequestWaive: boolean
	/** Why the row is not waiveable; null when eligible. */
	blockReason: string | null
}

/**
 * ENP may request a waive only for open billable postpaid debt on their own usage row.
 * Free/bonus cover and paid/settled/void statements are out of scope.
 * Unbilled rows are limited to the current Asia/Manila calendar month.
 */
export function evaluatePostpaidWaiveEligibility(
	input: PostpaidWaiveEligibilityInput
): PostpaidWaiveEligibility {
	if (!input.ownsLedger) {
		return { canRequestWaive: false, blockReason: "This charge is not on your wallet." }
	}
	if (input.waiveStatus === "pending") {
		return { canRequestWaive: false, blockReason: "A waive request is already pending." }
	}
	if (input.waiveStatus === "approved") {
		return { canRequestWaive: false, blockReason: "This charge was already waived." }
	}
	if (input.postpaidTokens <= 0) {
		return {
			canRequestWaive: false,
			blockReason: "Only billable postpaid Qredits can be waived.",
		}
	}
	if (input.postpaidStatementId === null || input.postpaidStatementId === undefined) {
		if (input.requireCurrentMonthUnbilled !== false) {
			const { periodStart, periodEnd } = postpaidPeriodContaining(input.now ?? new Date())
			const billableAt = input.billableAt
			if (billableAt < periodStart || billableAt >= periodEnd) {
				return {
					canRequestWaive: false,
					blockReason: "Waive requests are only available for this month's charges.",
				}
			}
		}
		return { canRequestWaive: true, blockReason: null }
	}
	if (input.statementStatus === null || input.statementStatus === undefined) {
		return { canRequestWaive: false, blockReason: "Statement for this charge was not found." }
	}
	if (!OPEN_UNPAID_STATEMENT_STATUSES.has(input.statementStatus)) {
		return {
			canRequestWaive: false,
			blockReason: `This charge is on a ${input.statementStatus} statement and can no longer be waived.`,
		}
	}
	if (input.statementAmountPaidPhp > 0) {
		return {
			canRequestWaive: false,
			blockReason: "This statement already has a confirmed payment.",
		}
	}
	return { canRequestWaive: true, blockReason: null }
}

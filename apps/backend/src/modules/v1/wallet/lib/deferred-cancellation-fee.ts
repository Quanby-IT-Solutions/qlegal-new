import { clientNoShowFeeApplies } from "./client-no-show-fee"

/** Matches `CLIENT_CANCELLATION_FEE_PHP` from @repo/contracts (kept local for unit tests). */
export const DEFERRED_CANCELLATION_FEE_PHP = 50 as const

/** Fee deferred on 2nd+ client cancel or any non-hybrid client no-show. */
export function deferredCancellationFeePhp(input: {
	event: "client_cancel" | "client_no_show"
	/** Prior client cancel count before this cancel (ignored for no-show). */
	priorClientCancelCount?: number
	/** Source appointment session mode; hybrid never carries a client no-show fee. */
	sessionMode?: string | null
}): number {
	if (input.event === "client_no_show") {
		return clientNoShowFeeApplies({ sessionMode: input.sessionMode })
			? DEFERRED_CANCELLATION_FEE_PHP
			: 0
	}
	const prior = Math.max(0, Math.floor(input.priorClientCancelCount ?? 0))
	return prior < 1 ? 0 : DEFERRED_CANCELLATION_FEE_PHP
}

/**
 * Quote charge = notarial breakdown total + pending deferred fees − wallet applied.
 * Deferred fees are flat (no MDR/VAT on debt).
 */
export function quoteChargeWithDeferredFeesPhp(input: {
	breakdownTotalPhp: number
	pendingDebtsPhp: number
	walletAppliedPhp?: number
}): number {
	const breakdown = Math.max(0, Math.floor(input.breakdownTotalPhp))
	const debts = Math.max(0, Math.floor(input.pendingDebtsPhp))
	const wallet = Math.max(0, Math.floor(input.walletAppliedPhp ?? 0))
	return Math.max(0, breakdown + debts - wallet)
}

/** ENP ledger entry type when a deferred debt is collected on a paid quote. */
export function enpLedgerEntryTypeForDebtReason(
	reason: "client_cancel" | "client_no_show"
): "cancellation_fee" | "no_show_fee" {
	return reason === "client_no_show" ? "no_show_fee" : "cancellation_fee"
}

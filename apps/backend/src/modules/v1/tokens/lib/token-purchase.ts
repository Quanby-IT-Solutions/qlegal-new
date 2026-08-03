/** Keep in sync with @repo/contracts TOKEN_PURCHASE_MIN_PHP / TOKEN_PURCHASE_MAX_PHP. */
export const TOKEN_PURCHASE_MIN_PHP = 10 as const
export const TOKEN_PURCHASE_MAX_PHP = 50_000 as const

/** ₱1 = 1 token; checkout amount equals tokens credited. */
export function tokensToCreditFromPurchaseAmount(amountPhp: number): number {
	return Math.max(0, Math.floor(Number(amountPhp) || 0))
}

export function isValidTokenPurchaseAmountPhp(amountPhp: number): boolean {
	const n = Math.floor(Number(amountPhp) || 0)
	return n >= TOKEN_PURCHASE_MIN_PHP && n <= TOKEN_PURCHASE_MAX_PHP
}

/**
 * Idempotent credit decision: if a ledger row already exists for this payment intent,
 * do not credit again.
 */
export function shouldCreditTokenPurchase(input: {
	purpose: string
	status: string
	tokensToCredit: number
	existingLedgerForIntent: boolean
}): { credit: boolean; reason: string } {
	if (input.purpose !== "token_purchase") {
		return { credit: false, reason: "wrong_purpose" }
	}
	if (input.status !== "succeeded") {
		return { credit: false, reason: "not_succeeded" }
	}
	if (input.tokensToCredit <= 0) {
		return { credit: false, reason: "zero_tokens" }
	}
	if (input.existingLedgerForIntent) {
		return { credit: false, reason: "already_credited" }
	}
	return { credit: true, reason: "ok" }
}

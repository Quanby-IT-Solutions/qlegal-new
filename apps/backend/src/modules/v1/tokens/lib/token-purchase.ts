/** Keep in sync with @repo/contracts token pricing constants. */
export const TOKEN_PHP_PER_TOKEN = 30 as const
export const TOKEN_PURCHASE_MIN_PHP = TOKEN_PHP_PER_TOKEN
/** Floor to a multiple of TOKEN_PHP_PER_TOKEN so max is always a valid purchase amount. */
export const TOKEN_PURCHASE_MAX_PHP = 49_980 as const

/** ₱30 = 1 token; only whole tokens are credited. */
export function tokensToCreditFromPurchaseAmount(amountPhp: number): number {
	const n = Math.max(0, Math.floor(Number(amountPhp) || 0))
	return Math.floor(n / TOKEN_PHP_PER_TOKEN)
}

export function isValidTokenPurchaseAmountPhp(amountPhp: number): boolean {
	const n = Math.floor(Number(amountPhp) || 0)
	if (n < TOKEN_PURCHASE_MIN_PHP || n > TOKEN_PURCHASE_MAX_PHP) return false
	return n % TOKEN_PHP_PER_TOKEN === 0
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

/** Session fee: 1 liveness token per unique person + 1 token per document. */
export function computeSessionTokenCharge(input: {
	participantCount: number
	documentCount: number
}): {
	livenessTokens: number
	documentTokens: number
	totalTokens: number
} {
	const livenessTokens = Math.max(0, Math.floor(input.participantCount))
	const documentTokens = Math.max(0, Math.floor(input.documentCount))
	return {
		livenessTokens,
		documentTokens,
		totalTokens: livenessTokens + documentTokens,
	}
}

/**
 * Apply purchased (or other) credits against outstanding debt first, then to available balance.
 */
export function applyTokenCreditAgainstDebt(input: {
	availableTokens: number
	tokenDebt: number
	creditTokens: number
}): {
	tokenDebt: number
	availableTokens: number
	debtRepaid: number
	creditedToBalance: number
} {
	const credit = Math.max(0, Math.floor(input.creditTokens))
	const debt = Math.max(0, Math.floor(input.tokenDebt))
	const available = Math.max(0, Math.floor(input.availableTokens))
	const debtRepaid = Math.min(debt, credit)
	const creditedToBalance = credit - debtRepaid
	return {
		tokenDebt: debt - debtRepaid,
		availableTokens: available + creditedToBalance,
		debtRepaid,
		creditedToBalance,
	}
}

/**
 * Session debit with optional debt for shortfall (allow session end).
 */
export function applySessionTokenDebit(input: {
	availableTokens: number
	tokenDebt: number
	chargeTokens: number
}): {
	availableTokens: number
	tokenDebt: number
	debitedFromBalance: number
	addedToDebt: number
} {
	const charge = Math.max(0, Math.floor(input.chargeTokens))
	const available = Math.max(0, Math.floor(input.availableTokens))
	const debt = Math.max(0, Math.floor(input.tokenDebt))
	const debitedFromBalance = Math.min(available, charge)
	const addedToDebt = charge - debitedFromBalance
	return {
		availableTokens: available - debitedFromBalance,
		tokenDebt: debt + addedToDebt,
		debitedFromBalance,
		addedToDebt,
	}
}

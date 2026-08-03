import {
	isValidTokenPurchaseAmountPhp,
	shouldCreditTokenPurchase,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	tokensToCreditFromPurchaseAmount,
} from "./token-purchase"

describe("token purchase validation", () => {
	it("accepts amounts within ₱10–₱50,000", () => {
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MIN_PHP)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(100)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MAX_PHP)).toBe(true)
	})

	it("rejects amounts below min or above max", () => {
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MIN_PHP - 1)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(9)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MAX_PHP + 1)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(0)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(-10)).toBe(false)
	})

	it("credits 1 token per PHP (floored)", () => {
		expect(tokensToCreditFromPurchaseAmount(10)).toBe(10)
		expect(tokensToCreditFromPurchaseAmount(100.9)).toBe(100)
		expect(tokensToCreditFromPurchaseAmount(0)).toBe(0)
	})
})

describe("token purchase credit idempotency", () => {
	it("credits once for a succeeded token_purchase", () => {
		expect(
			shouldCreditTokenPurchase({
				purpose: "token_purchase",
				status: "succeeded",
				tokensToCredit: 50,
				existingLedgerForIntent: false,
			})
		).toEqual({ credit: true, reason: "ok" })
	})

	it("does not double-credit when ledger already has the payment intent", () => {
		expect(
			shouldCreditTokenPurchase({
				purpose: "token_purchase",
				status: "succeeded",
				tokensToCredit: 50,
				existingLedgerForIntent: true,
			})
		).toEqual({ credit: false, reason: "already_credited" })
	})

	it("skips non-token purposes and non-succeeded intents", () => {
		expect(
			shouldCreditTokenPurchase({
				purpose: "meeting_session",
				status: "succeeded",
				tokensToCredit: 50,
				existingLedgerForIntent: false,
			}).credit
		).toBe(false)
		expect(
			shouldCreditTokenPurchase({
				purpose: "token_purchase",
				status: "processing",
				tokensToCredit: 50,
				existingLedgerForIntent: false,
			}).credit
		).toBe(false)
	})
})

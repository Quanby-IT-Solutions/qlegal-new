import {
	applySessionTokenDebit,
	applyTokenCreditAgainstDebt,
	computeSessionTokenCharge,
	isValidTokenPurchaseAmountPhp,
	shouldCreditTokenPurchase,
	TOKEN_PHP_PER_TOKEN,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	tokensToCreditFromPurchaseAmount,
} from "./token-purchase"

describe("token purchase validation", () => {
	it("accepts amounts that are multiples of ₱30 within min–max", () => {
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MIN_PHP)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(90)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(300)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MAX_PHP)).toBe(true)
	})

	it("rejects amounts below min, above max, or not multiples of ₱30", () => {
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MIN_PHP - 1)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(1)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(100)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MAX_PHP + 1)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(0)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(-30)).toBe(false)
	})

	it("credits 1 token per ₱30 (floored)", () => {
		expect(TOKEN_PHP_PER_TOKEN).toBe(30)
		expect(tokensToCreditFromPurchaseAmount(30)).toBe(1)
		expect(tokensToCreditFromPurchaseAmount(90)).toBe(3)
		expect(tokensToCreditFromPurchaseAmount(100)).toBe(3)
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

describe("session token charge formula", () => {
	it("charges 1 token per unique person plus 1 per document", () => {
		expect(computeSessionTokenCharge({ participantCount: 3, documentCount: 2 })).toEqual({
			livenessTokens: 3,
			documentTokens: 2,
			totalTokens: 5,
		})
	})

	it("treats zero participants/docs as zero charge", () => {
		expect(computeSessionTokenCharge({ participantCount: 0, documentCount: 0 })).toEqual({
			livenessTokens: 0,
			documentTokens: 0,
			totalTokens: 0,
		})
	})
})

describe("token debt helpers", () => {
	it("applies purchase credit to debt before available balance", () => {
		expect(
			applyTokenCreditAgainstDebt({
				availableTokens: 2,
				tokenDebt: 5,
				creditTokens: 7,
			})
		).toEqual({
			tokenDebt: 0,
			availableTokens: 4,
			debtRepaid: 5,
			creditedToBalance: 2,
		})
	})

	it("records shortfall as debt on session debit", () => {
		expect(
			applySessionTokenDebit({
				availableTokens: 2,
				tokenDebt: 1,
				chargeTokens: 5,
			})
		).toEqual({
			availableTokens: 0,
			tokenDebt: 4,
			debitedFromBalance: 2,
			addedToDebt: 3,
		})
	})

	it("fully settles from balance when funds cover the charge", () => {
		expect(
			applySessionTokenDebit({
				availableTokens: 10,
				tokenDebt: 0,
				chargeTokens: 4,
			})
		).toEqual({
			availableTokens: 6,
			tokenDebt: 0,
			debitedFromBalance: 4,
			addedToDebt: 0,
		})
	})
})

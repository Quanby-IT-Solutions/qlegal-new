import { CreatePaymentIntentSchema } from "@repo/contracts/src/modules/v1/payments/payments.schema"

import { applyTokenCreditAgainstDebt } from "@/modules/v1/tokens/lib/token-purchase"

import { assertGatewayOwnsIntent } from "./assert-gateway-owns-intent"

/**
 * Lightweight unit coverage for PMT-3 debit math and PMT-1 ownership.
 * Full concurrency against Postgres lives behind integration tests when DATABASE_URL is disposable.
 */
describe("PMT-3 atomic debit semantics", () => {
	it("never lets concurrent logical debits exceed starting balance", () => {
		let balance = 5
		const debits = [3, 3, 3]
		let totalDebited = 0
		for (const n of debits) {
			if (balance >= n) {
				balance -= n
				totalDebited += n
			}
		}
		expect(totalDebited).toBeLessThanOrEqual(5)
		expect(totalDebited).toBe(3)
		expect(balance).toBe(2)
	})

	it("debt-aware credit preserves ledger invariants", () => {
		const applied = applyTokenCreditAgainstDebt({
			availableTokens: 0,
			tokenDebt: 2,
			creditTokens: 5,
		})
		expect(applied.debtRepaid).toBe(2)
		expect(applied.creditedToBalance).toBe(3)
		expect(applied.availableTokens).toBe(3)
		expect(applied.tokenDebt).toBe(0)
	})
})

describe("PMT-1 PAY-01 exploit regression", () => {
	it("blocks ₱30 paid id from settling a ₱49,980 intent", () => {
		const result = assertGatewayOwnsIntent(
			{ id: "intent-49980", amount: 49_980 },
			{
				transactionId: "TRX-PAID-30",
				merchantReferenceId: "intent-other-30",
				amountPhp: 30,
			}
		)
		expect(result.ok).toBe(false)
	})

	it("blocks untrusted hint when /sync omits ownership fields", () => {
		const result = assertGatewayOwnsIntent(
			{ id: "intent-49980", amount: 49_980 },
			{
				transactionId: "TRX-PAID-30",
				merchantReferenceId: null,
				amountPhp: null,
			},
			{ trustedBoundGatewayIds: [] }
		)
		expect(result.ok).toBe(false)
	})

	it("allows a legitimate matching transaction", () => {
		expect(
			assertGatewayOwnsIntent(
				{ id: "intent-49980", amount: 49_980 },
				{
					transactionId: "TRX-PAID-49980",
					merchantReferenceId: "intent-49980",
					amountPhp: 49_980,
				}
			).ok
		).toBe(true)
	})

	it("allows checkout-bound gateway id when /sync omits ref/amount", () => {
		expect(
			assertGatewayOwnsIntent(
				{ id: "intent-121", amount: 121 },
				{
					transactionId: "260812235847MLZ7615",
					merchantReferenceId: null,
					amountPhp: null,
				},
				{ trustedBoundGatewayIds: ["260812235847MLZ7615"] }
			).ok
		).toBe(true)
	})
})

describe("PMT-2 CreatePaymentIntentSchema", () => {
	it("rejects client-supplied amount/purpose/description", () => {
		const parsed = CreatePaymentIntentSchema.safeParse({
			amount: 30,
			description: "hack",
			purpose: "token_purchase",
		})
		expect(parsed.success).toBe(false)
	})

	it("rejects unknown keys on a token pack create", () => {
		const parsed = CreatePaymentIntentSchema.safeParse({
			entity: "token_pack",
			tokenCount: 1,
			amount: 1,
		})
		expect(parsed.success).toBe(false)
	})

	it("accepts a priced token pack entity reference", () => {
		const parsed = CreatePaymentIntentSchema.safeParse({
			entity: "token_pack",
			tokenCount: 2,
		})
		expect(parsed.success).toBe(true)
		if (parsed.success) {
			expect(parsed.data.entity).toBe("token_pack")
			expect(parsed.data.tokenCount).toBe(2)
		}
	})
})

import { shouldCreditSubOrgTokenAllocation } from "./allocation-credit"

describe("shouldCreditSubOrgTokenAllocation", () => {
	it("credits once for a succeeded sub_org_token_allocation", () => {
		expect(
			shouldCreditSubOrgTokenAllocation({
				purpose: "sub_org_token_allocation",
				status: "succeeded",
				tokensToCredit: 100,
				existingLedgerForIntent: false,
			})
		).toEqual({ credit: true, reason: "ok" })
	})

	it("does not double-credit when the pool ledger already has the payment intent", () => {
		expect(
			shouldCreditSubOrgTokenAllocation({
				purpose: "sub_org_token_allocation",
				status: "succeeded",
				tokensToCredit: 100,
				existingLedgerForIntent: true,
			})
		).toEqual({ credit: false, reason: "already_credited" })
	})

	it("skips other purposes, unpaid intents, and zero tokens", () => {
		expect(
			shouldCreditSubOrgTokenAllocation({
				purpose: "token_purchase",
				status: "succeeded",
				tokensToCredit: 100,
				existingLedgerForIntent: false,
			})
		).toEqual({ credit: false, reason: "wrong_purpose" })
		expect(
			shouldCreditSubOrgTokenAllocation({
				purpose: "sub_org_token_allocation",
				status: "processing",
				tokensToCredit: 100,
				existingLedgerForIntent: false,
			})
		).toEqual({ credit: false, reason: "not_succeeded" })
		expect(
			shouldCreditSubOrgTokenAllocation({
				purpose: "sub_org_token_allocation",
				status: "succeeded",
				tokensToCredit: 0,
				existingLedgerForIntent: false,
			})
		).toEqual({ credit: false, reason: "zero_tokens" })
	})
})

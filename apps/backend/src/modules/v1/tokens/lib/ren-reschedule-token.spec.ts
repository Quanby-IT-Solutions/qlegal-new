import { applySessionTokenDebit } from "../lib/token-purchase"

describe("REN in-session reschedule Qredit charge", () => {
	it("debits exactly 1 Qredit from available balance without debt", () => {
		const applied = applySessionTokenDebit({
			availableTokens: 3,
			tokenDebt: 0,
			chargeTokens: 1,
		})
		expect(applied).toEqual({
			availableTokens: 2,
			tokenDebt: 0,
			debitedFromBalance: 1,
			addedToDebt: 0,
		})
	})

	it("would add debt when balance is empty (service must reject before applying)", () => {
		const applied = applySessionTokenDebit({
			availableTokens: 0,
			tokenDebt: 0,
			chargeTokens: 1,
		})
		expect(applied.addedToDebt).toBe(1)
		expect(applied.debitedFromBalance).toBe(0)
	})
})

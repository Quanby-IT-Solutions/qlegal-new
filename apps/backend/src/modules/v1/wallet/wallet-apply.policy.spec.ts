/** Mirrors wallet apply allocation for quote payment. */
function remainingDueAfterWallet(
	quoteTotalPhp: number,
	walletBalancePhp: number,
	alreadyAppliedPhp = 0
) {
	const remainingBefore = Math.max(0, quoteTotalPhp - alreadyAppliedPhp)
	const applied = Math.min(walletBalancePhp, remainingBefore)
	return {
		appliedPhp: applied,
		remainingDuePhp: remainingBefore - applied,
		fullyCovered: remainingBefore - applied <= 0 && quoteTotalPhp > 0,
	}
}

describe("QLegal Wallet quote apply", () => {
	it("fully covers when balance >= quote", () => {
		expect(remainingDueAfterWallet(1000, 1500)).toEqual({
			appliedPhp: 1000,
			remainingDuePhp: 0,
			fullyCovered: true,
		})
	})

	it("charges the difference when balance is partial", () => {
		expect(remainingDueAfterWallet(1000, 300)).toEqual({
			appliedPhp: 300,
			remainingDuePhp: 700,
			fullyCovered: false,
		})
	})

	it("accounts for prior wallet applications", () => {
		expect(remainingDueAfterWallet(1000, 200, 400)).toEqual({
			appliedPhp: 200,
			remainingDuePhp: 400,
			fullyCovered: false,
		})
	})
})

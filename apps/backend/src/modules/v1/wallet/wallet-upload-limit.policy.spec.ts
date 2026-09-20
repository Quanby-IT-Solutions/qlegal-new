/** Mirrors WalletService.debitForUploadLimitUpgrade balance gate + allocate path. */
function canPayUploadLimitWithWallet(input: {
	availableBalancePhp: number
	upgradePricePhp: number
}): { ok: boolean; reason: "ok" | "insufficient" | "invalid_price" } {
	const price = Math.max(0, Math.floor(input.upgradePricePhp))
	const balance = Math.max(0, Math.floor(input.availableBalancePhp))
	if (price <= 0) return { ok: false, reason: "invalid_price" }
	if (balance < price) return { ok: false, reason: "insufficient" }
	return { ok: true, reason: "ok" }
}

/** FIFO burn of remainingPhp on credit rows (mirrors allocateFromCreditsTx). */
function allocateUploadLimitFromCredits(input: {
	credits: Array<{ id: string; remainingPhp: number }>
	amountPhp: number
}): {
	ok: boolean
	remainingAfter: Array<{ id: string; remainingPhp: number }>
	debitedPhp: number
} {
	let remaining = Math.max(0, Math.floor(input.amountPhp))
	const remainingAfter = input.credits.map(c => ({ ...c }))
	let debitedPhp = 0
	for (const credit of remainingAfter) {
		if (remaining <= 0) break
		const available = credit.remainingPhp
		if (available <= 0) continue
		const take = Math.min(available, remaining)
		credit.remainingPhp = available - take
		remaining -= take
		debitedPhp += take
	}
	return {
		ok: remaining === 0,
		remainingAfter,
		debitedPhp,
	}
}

describe("upload-limit pay with wallet", () => {
	it("allows pay when balance covers the upgrade price", () => {
		expect(canPayUploadLimitWithWallet({ availableBalancePhp: 500, upgradePricePhp: 50 })).toEqual({
			ok: true,
			reason: "ok",
		})
	})

	it("rejects insufficient balance", () => {
		expect(canPayUploadLimitWithWallet({ availableBalancePhp: 40, upgradePricePhp: 50 })).toEqual({
			ok: false,
			reason: "insufficient",
		})
	})

	it("rejects non-positive upgrade prices", () => {
		expect(canPayUploadLimitWithWallet({ availableBalancePhp: 500, upgradePricePhp: 0 })).toEqual({
			ok: false,
			reason: "invalid_price",
		})
	})

	it("burns FIFO remainingPhp across top_up credits", () => {
		const result = allocateUploadLimitFromCredits({
			credits: [
				{ id: "c1", remainingPhp: 30 },
				{ id: "c2", remainingPhp: 100 },
			],
			amountPhp: 50,
		})
		expect(result.ok).toBe(true)
		expect(result.debitedPhp).toBe(50)
		expect(result.remainingAfter).toEqual([
			{ id: "c1", remainingPhp: 0 },
			{ id: "c2", remainingPhp: 80 },
		])
	})

	it("fails allocation when credits cannot cover amount", () => {
		const result = allocateUploadLimitFromCredits({
			credits: [{ id: "c1", remainingPhp: 20 }],
			amountPhp: 50,
		})
		expect(result.ok).toBe(false)
		expect(result.debitedPhp).toBe(20)
	})
})

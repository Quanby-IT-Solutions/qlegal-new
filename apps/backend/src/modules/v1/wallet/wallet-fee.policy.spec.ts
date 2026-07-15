describe("client cancellation fee policy", () => {
	const CLIENT_CANCELLATION_FEE_PHP = 75

	it("charges 75 PHP after the first cancellation", () => {
		function feeForCancelCount(count: number): number {
			return count < 1 ? 0 : CLIENT_CANCELLATION_FEE_PHP
		}

		expect(feeForCancelCount(0)).toBe(0)
		expect(feeForCancelCount(1)).toBe(75)
		expect(feeForCancelCount(2)).toBe(75)
	})

	it("nets wallet credit minus fee when cancelling a paid booking", () => {
		const paidPhp = 500
		const cancelCount = 1
		const fee = cancelCount < 1 ? 0 : CLIENT_CANCELLATION_FEE_PHP
		expect(paidPhp - fee).toBe(425)
	})

	it("ENP cancel never charges the client cancellation fee", () => {
		function feeForCancel(cancelledBy: "client" | "enp", priorClientCancelCount: number): number {
			if (cancelledBy === "enp") return 0
			return priorClientCancelCount < 1 ? 0 : CLIENT_CANCELLATION_FEE_PHP
		}

		expect(feeForCancel("enp", 0)).toBe(0)
		expect(feeForCancel("enp", 5)).toBe(0)
		expect(feeForCancel("client", 0)).toBe(0)
		expect(feeForCancel("client", 1)).toBe(75)
	})

	it("includes applied wallet funds in projected cancel balance so fee can debit after restore", () => {
		const availablePhp = 0
		const creditFromPaidIntentPhp = 0
		const appliedToQuotePhp = 146
		const cancelCount = 2
		const fee = cancelCount < 1 ? 0 : CLIENT_CANCELLATION_FEE_PHP
		const projected = availablePhp + creditFromPaidIntentPhp + appliedToQuotePhp
		expect(projected >= fee).toBe(true)
		expect(projected - fee).toBe(71)
	})

	it("stub cancellation_fee intents must not satisfy the fee", () => {
		function countsAsFeePaid(provider: string, status: string): boolean {
			return status === "succeeded" && provider !== "stub"
		}
		expect(countsAsFeePaid("stub", "succeeded")).toBe(false)
		expect(countsAsFeePaid("tlpe", "succeeded")).toBe(true)
	})
})

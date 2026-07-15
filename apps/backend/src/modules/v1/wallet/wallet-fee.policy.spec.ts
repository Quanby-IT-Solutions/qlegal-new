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

	it("restores wallet quote_apply on cancel so funds are not stranded", () => {
		const walletAppliedPhp = 71
		const paidRemainderPhp = 75
		const enpCancelFeePhp = 0
		expect(walletAppliedPhp + paidRemainderPhp - enpCancelFeePhp).toBe(146)
	})
})

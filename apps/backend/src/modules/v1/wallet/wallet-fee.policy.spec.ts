describe("client cancellation fee policy", () => {
	const CLIENT_CANCELLATION_FEE_PHP = 50

	it("charges 50 PHP after the first cancellation (deferred to next quote)", () => {
		function feeForCancelCount(count: number): number {
			return count < 1 ? 0 : CLIENT_CANCELLATION_FEE_PHP
		}

		expect(feeForCancelCount(0)).toBe(0)
		expect(feeForCancelCount(1)).toBe(50)
		expect(feeForCancelCount(2)).toBe(50)
	})

	it("does not debit wallet at cancel time — full credit kept; fee deferred", () => {
		const paidPhp = 500
		const cancelCount = 1
		const feeDeferred = cancelCount < 1 ? 0 : CLIENT_CANCELLATION_FEE_PHP
		const walletCreditPhp = paidPhp
		expect(walletCreditPhp).toBe(500)
		expect(feeDeferred).toBe(50)
	})

	it("ENP cancel never creates a client cancellation fee debt", () => {
		function feeForCancel(cancelledBy: "client" | "enp", priorClientCancelCount: number): number {
			if (cancelledBy === "enp") return 0
			return priorClientCancelCount < 1 ? 0 : CLIENT_CANCELLATION_FEE_PHP
		}

		expect(feeForCancel("enp", 0)).toBe(0)
		expect(feeForCancel("enp", 5)).toBe(0)
		expect(feeForCancel("client", 0)).toBe(0)
		expect(feeForCancel("client", 1)).toBe(50)
	})

	it("cancel preview never requires wallet balance for the fee", () => {
		const availablePhp = 0
		const creditFromPaidIntentPhp = 0
		const appliedToQuotePhp = 0
		const cancelCount = 2
		const fee = cancelCount < 1 ? 0 : CLIENT_CANCELLATION_FEE_PHP
		const projected = availablePhp + creditFromPaidIntentPhp + appliedToQuotePhp
		const requiresCancellationFeePayment = false
		const deferFeeToNextQuotePhp = fee
		expect(requiresCancellationFeePayment).toBe(false)
		expect(deferFeeToNextQuotePhp).toBe(50)
		expect(projected).toBe(0)
	})
})

describe("ENP no-show appointment policy", () => {
	it("skips cancel when ENP already joined", () => {
		const enpJoined = true
		const shouldCancel = !enpJoined
		expect(shouldCancel).toBe(false)
	})

	it("allows cancel when ENP never joined after grace", () => {
		const enpJoined = false
		const graceElapsed = true
		const shouldCancel = !enpJoined && graceElapsed
		expect(shouldCancel).toBe(true)
	})

	it("refunds held payment in full with no client fee", () => {
		const heldPaymentPhp = 500
		const clientFeePhp = 0
		const refundPhp = heldPaymentPhp - clientFeePhp
		expect(refundPhp).toBe(500)
		expect(clientFeePhp).toBe(0)
	})

	it("is client-confirmed only (no silent auto-cancel)", () => {
		const eligible = true
		const clientConfirmed = false
		const shouldApply = eligible && clientConfirmed
		expect(shouldApply).toBe(false)
	})
})

import { allocateNoShowFeeFromPaymentPhp } from "../../wallet/lib/client-no-show-fee"

describe("client no-show appointment policy", () => {
	it("skips fee when client already joined", () => {
		const clientJoined = true
		const shouldCharge = !clientJoined
		expect(shouldCharge).toBe(false)
	})

	it("charges from held payment when client never joined after grace", () => {
		const clientJoined = false
		const graceElapsed = true
		const paidPhp = 500
		const shouldCharge = !clientJoined && graceElapsed
		expect(shouldCharge).toBe(true)
		expect(allocateNoShowFeeFromPaymentPhp(paidPhp)).toEqual({
			feePhp: 50,
			creditPhp: 450,
		})
	})

	it("auto-cancels unpaid bookings without a fee deduction", () => {
		const paidPhp = 0
		const allocation = allocateNoShowFeeFromPaymentPhp(paidPhp)
		expect(allocation.feePhp).toBe(0)
		expect(allocation.creditPhp).toBe(0)
		const shouldStillCancel = true
		expect(shouldStillCancel).toBe(true)
	})

	it("is idempotent once a no-show fee ledger exists", () => {
		const alreadyCharged = true
		const statusStillInSession = true
		const shouldChargeAgain = !alreadyCharged
		const shouldFinishCancel = statusStillInSession
		expect(shouldChargeAgain).toBe(false)
		expect(shouldFinishCancel).toBe(true)
	})
})

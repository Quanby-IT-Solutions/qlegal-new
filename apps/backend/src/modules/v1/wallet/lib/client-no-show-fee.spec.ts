import {
	allocateNoShowFeeFromPaymentPhp,
	CLIENT_NO_SHOW_FEE_PHP,
	clientNoShowCancelBlockedReason,
	clientNoShowFeeApplies,
	HYBRID_CLIENT_NO_SHOW_UNAVAILABLE_REASON,
} from "./client-no-show-fee"

describe("clientNoShowFeeApplies", () => {
	it("never applies to hybrid sessions (the client may appear in person)", () => {
		expect(clientNoShowFeeApplies({ sessionMode: "hybrid" })).toBe(false)
	})

	it("still applies to remote and in-person sessions", () => {
		expect(clientNoShowFeeApplies({ sessionMode: "remote" })).toBe(true)
		expect(clientNoShowFeeApplies({ sessionMode: "in_person" })).toBe(true)
	})

	it("treats an unknown session mode as non-hybrid (unchanged behavior)", () => {
		expect(clientNoShowFeeApplies({ sessionMode: null })).toBe(true)
		expect(clientNoShowFeeApplies({ sessionMode: undefined })).toBe(true)
	})
})

describe("clientNoShowCancelBlockedReason", () => {
	it("blocks the client no-show cancel for hybrid sessions with a clear message", () => {
		expect(clientNoShowCancelBlockedReason({ sessionMode: "hybrid" })).toBe(
			HYBRID_CLIENT_NO_SHOW_UNAVAILABLE_REASON
		)
		expect(HYBRID_CLIENT_NO_SHOW_UNAVAILABLE_REASON).toMatch(/hybrid/i)
	})

	it("does not block REN (remote) or IEN (in_person) sessions", () => {
		expect(clientNoShowCancelBlockedReason({ sessionMode: "remote" })).toBeNull()
		expect(clientNoShowCancelBlockedReason({ sessionMode: "in_person" })).toBeNull()
		expect(clientNoShowCancelBlockedReason({ sessionMode: null })).toBeNull()
	})
})

describe("held-payment no-show split by session mode", () => {
	const feeCapFor = (sessionMode: string) =>
		clientNoShowFeeApplies({ sessionMode }) ? CLIENT_NO_SHOW_FEE_PHP : 0

	it("REN and IEN still net the ₱50 fee from a held payment", () => {
		expect(allocateNoShowFeeFromPaymentPhp(1000, feeCapFor("remote"))).toEqual({
			feePhp: 50,
			creditPhp: 950,
		})
		expect(allocateNoShowFeeFromPaymentPhp(1000, feeCapFor("in_person"))).toEqual({
			feePhp: 50,
			creditPhp: 950,
		})
	})

	it("hybrid takes no fee", () => {
		expect(allocateNoShowFeeFromPaymentPhp(1000, feeCapFor("hybrid"))).toEqual({
			feePhp: 0,
			creditPhp: 1000,
		})
	})
})

describe("allocateNoShowFeeFromPaymentPhp with a zero fee cap (hybrid)", () => {
	it("credits the whole held payment and takes no fee", () => {
		expect(allocateNoShowFeeFromPaymentPhp(1000, 0)).toEqual({ feePhp: 0, creditPhp: 1000 })
	})
})

describe("allocateNoShowFeeFromPaymentPhp", () => {
	it("nets ₱50 from a paid booking above the fee", () => {
		expect(allocateNoShowFeeFromPaymentPhp(1000)).toEqual({
			feePhp: CLIENT_NO_SHOW_FEE_PHP,
			creditPhp: 950,
		})
	})

	it("caps the fee at the paid amount when paid is below ₱50", () => {
		expect(allocateNoShowFeeFromPaymentPhp(40)).toEqual({
			feePhp: 40,
			creditPhp: 0,
		})
	})

	it("returns zeros for unpaid / zero payment", () => {
		expect(allocateNoShowFeeFromPaymentPhp(0)).toEqual({ feePhp: 0, creditPhp: 0 })
		expect(allocateNoShowFeeFromPaymentPhp(-10)).toEqual({ feePhp: 0, creditPhp: 0 })
	})

	it("floors fractional amounts", () => {
		expect(allocateNoShowFeeFromPaymentPhp(50.9)).toEqual({
			feePhp: 50,
			creditPhp: 0,
		})
	})
})

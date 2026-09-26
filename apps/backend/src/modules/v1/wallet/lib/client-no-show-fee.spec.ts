import { allocateNoShowFeeFromPaymentPhp, CLIENT_NO_SHOW_FEE_PHP } from "./client-no-show-fee"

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

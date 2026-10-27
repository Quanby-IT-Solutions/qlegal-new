import {
	bookingQuoteCashAllowed,
	bookingQuoteRequiresOnlinePayment,
	bookingSettlesOutsidePlatform,
	meetingStartRequiresOnlinePaymentCoverage,
} from "./booking-quote-payment"

describe("bookingQuoteRequiresOnlinePayment", () => {
	it("requires online payment for remote and hybrid", () => {
		expect(bookingQuoteRequiresOnlinePayment("remote")).toBe(true)
		expect(bookingQuoteRequiresOnlinePayment("hybrid")).toBe(true)
	})

	it("does not require online payment for in-person (cash allowed)", () => {
		expect(bookingQuoteRequiresOnlinePayment("in_person")).toBe(false)
	})
})

describe("bookingQuoteCashAllowed", () => {
	it("allows cash for in-person, and for a remote quote the notary marked as cash", () => {
		expect(bookingQuoteCashAllowed("in_person")).toBe(true)
		expect(bookingQuoteCashAllowed("remote")).toBe(false)
		expect(bookingQuoteCashAllowed("remote", "altpaynet")).toBe(false)
		expect(bookingQuoteCashAllowed("remote", "external")).toBe(false)
		expect(bookingQuoteCashAllowed("remote", "cash")).toBe(true)
		expect(bookingQuoteCashAllowed("hybrid", "cash")).toBe(false)
		expect(bookingQuoteCashAllowed("hybrid")).toBe(false)
	})
})

describe("bookingSettlesOutsidePlatform", () => {
	it("treats cash and billed as settled outside the platform", () => {
		expect(bookingSettlesOutsidePlatform("cash")).toBe(true)
		expect(bookingSettlesOutsidePlatform("billed")).toBe(true)
		expect(bookingSettlesOutsidePlatform("online")).toBe(false)
		expect(bookingSettlesOutsidePlatform(null)).toBe(false)
	})
})

describe("meetingStartRequiresOnlinePaymentCoverage", () => {
	it("does not require coverage for billed REN with positive book fees", () => {
		expect(
			meetingStartRequiresOnlinePaymentCoverage({
				notarialFeePhp: 242,
				outstandingPhp: 0,
				bookingPaymentMethod: "billed",
				sessionMode: "remote",
			})
		).toBe(false)
	})

	it("does not require coverage for cash with positive fees", () => {
		expect(
			meetingStartRequiresOnlinePaymentCoverage({
				notarialFeePhp: 100,
				outstandingPhp: 0,
				bookingPaymentMethod: "cash",
				sessionMode: "remote",
			})
		).toBe(false)
	})

	it("requires coverage for online / unpaid REN with positive fees", () => {
		expect(
			meetingStartRequiresOnlinePaymentCoverage({
				notarialFeePhp: 100,
				outstandingPhp: 0,
				bookingPaymentMethod: "online",
				sessionMode: "remote",
			})
		).toBe(true)
		expect(
			meetingStartRequiresOnlinePaymentCoverage({
				notarialFeePhp: 100,
				outstandingPhp: 0,
				bookingPaymentMethod: null,
				sessionMode: "remote",
			})
		).toBe(true)
	})

	it("does not require coverage when fees and cancellation debt are zero", () => {
		expect(
			meetingStartRequiresOnlinePaymentCoverage({
				notarialFeePhp: 0,
				outstandingPhp: 0,
				bookingPaymentMethod: null,
				sessionMode: "remote",
			})
		).toBe(false)
	})
})

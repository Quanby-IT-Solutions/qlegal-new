import {
	bookingQuoteCashAllowed,
	bookingQuoteRequiresOnlinePayment,
	bookingSettlesOutsidePlatform,
	meetingBaseFeeSettledAsPaid,
	meetingOnPlatformAmountDuePhp,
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
	it("treats cash, billed, and waived as settled outside the platform", () => {
		expect(bookingSettlesOutsidePlatform("cash")).toBe(true)
		expect(bookingSettlesOutsidePlatform("billed")).toBe(true)
		expect(bookingSettlesOutsidePlatform("waived")).toBe(true)
		expect(bookingSettlesOutsidePlatform("online")).toBe(false)
		expect(bookingSettlesOutsidePlatform(null)).toBe(false)
	})
})

describe("meetingOnPlatformAmountDuePhp", () => {
	it("zeros on-platform due for billed retainers and waived quotes while keeping online charges", () => {
		expect(meetingOnPlatformAmountDuePhp({ bookingPaymentMethod: "billed", chargePhp: 300 })).toBe(
			0
		)
		expect(meetingOnPlatformAmountDuePhp({ bookingPaymentMethod: "waived", chargePhp: 300 })).toBe(
			0
		)
		expect(meetingOnPlatformAmountDuePhp({ bookingPaymentMethod: "online", chargePhp: 300 })).toBe(
			300
		)
		expect(meetingOnPlatformAmountDuePhp({ bookingPaymentMethod: "cash", chargePhp: 300 })).toBe(
			300
		)
	})
})

describe("meetingBaseFeeSettledAsPaid", () => {
	it("marks billed bookings paid with nothing due on-platform", () => {
		expect(
			meetingBaseFeeSettledAsPaid({
				bookingPaymentMethod: "billed",
				required: true,
				amountDuePhp: 0,
				tokenCreditAppliedPhp: 0,
				intentSucceeded: false,
			})
		).toBe(true)
	})

	it("marks waived / pro bono quote acceptance as paid so fees stay locked", () => {
		expect(
			meetingBaseFeeSettledAsPaid({
				bookingPaymentMethod: "waived",
				required: false,
				amountDuePhp: 0,
				tokenCreditAppliedPhp: 0,
				intentSucceeded: false,
			})
		).toBe(true)
	})

	it("marks cash paid only after the session ends", () => {
		expect(
			meetingBaseFeeSettledAsPaid({
				bookingPaymentMethod: "cash",
				appointmentStatus: "in_session",
				required: true,
				amountDuePhp: 300,
				tokenCreditAppliedPhp: 0,
				intentSucceeded: false,
			})
		).toBe(false)
		expect(
			meetingBaseFeeSettledAsPaid({
				bookingPaymentMethod: "cash",
				appointmentStatus: "ended",
				required: true,
				amountDuePhp: 300,
				tokenCreditAppliedPhp: 0,
				intentSucceeded: false,
			})
		).toBe(true)
	})

	it("does not treat wallet credit as settlement without a succeeded intent", () => {
		expect(
			meetingBaseFeeSettledAsPaid({
				bookingPaymentMethod: "online",
				required: true,
				amountDuePhp: 0,
				tokenCreditAppliedPhp: 500,
				intentSucceeded: false,
			})
		).toBe(false)
		expect(
			meetingBaseFeeSettledAsPaid({
				bookingPaymentMethod: "online",
				required: true,
				amountDuePhp: 0,
				tokenCreditAppliedPhp: 0,
				intentSucceeded: true,
			})
		).toBe(true)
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

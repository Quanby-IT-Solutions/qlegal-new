import {
	expectedMeetingChargePhp,
	isMeetingCheckoutAmountStale,
	meetingPaymentCreditCoversQuote,
} from "./meeting-payment-credit.utils"

describe("meeting payment wallet charge helpers", () => {
	it("covers quote when balance >= total", () => {
		expect(meetingPaymentCreditCoversQuote(146, 146)).toBe(true)
		expect(meetingPaymentCreditCoversQuote(70, 146)).toBe(false)
	})

	it("computes remaining charge after wallet apply", () => {
		expect(expectedMeetingChargePhp(146, 71)).toBe(75)
		expect(expectedMeetingChargePhp(146, 146)).toBe(0)
		expect(expectedMeetingChargePhp(146, 0)).toBe(146)
	})

	it("does not treat wallet remainder checkouts as stale", () => {
		expect(
			isMeetingCheckoutAmountStale({
				paid: false,
				intentAmountPhp: 75,
				expectedChargePhp: 75,
				intentStatus: "processing",
			})
		).toBe(false)
	})

	it("marks checkout stale when amount no longer matches expected charge", () => {
		expect(
			isMeetingCheckoutAmountStale({
				paid: false,
				intentAmountPhp: 146,
				expectedChargePhp: 75,
				intentStatus: "processing",
			})
		).toBe(true)
	})
})

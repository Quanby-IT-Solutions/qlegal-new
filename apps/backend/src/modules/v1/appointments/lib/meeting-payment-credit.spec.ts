import { meetingPaymentCreditCoversQuote } from "@/modules/v1/appointments/lib/meeting-payment-credit.utils"

describe("meetingPaymentCreditCoversQuote", () => {
	it("covers quote when credit amount is sufficient", () => {
		expect(meetingPaymentCreditCoversQuote(183, 183)).toBe(true)
		expect(meetingPaymentCreditCoversQuote(200, 183)).toBe(true)
	})

	it("does not cover when credit is below quote total", () => {
		expect(meetingPaymentCreditCoversQuote(150, 183)).toBe(false)
	})

	it("does not cover zero-fee quotes", () => {
		expect(meetingPaymentCreditCoversQuote(183, 0)).toBe(false)
	})
})

import { bookingQuoteCashAllowed, bookingQuoteRequiresOnlinePayment } from "./booking-quote-payment"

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
	it("allows cash only for in-person", () => {
		expect(bookingQuoteCashAllowed("in_person")).toBe(true)
		expect(bookingQuoteCashAllowed("remote")).toBe(false)
		expect(bookingQuoteCashAllowed("hybrid")).toBe(false)
	})
})

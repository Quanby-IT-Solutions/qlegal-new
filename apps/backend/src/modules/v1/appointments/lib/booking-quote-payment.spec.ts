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

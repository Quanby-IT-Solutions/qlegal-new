import {
	bookingQuoteCashAllowed,
	bookingQuoteRequiresOnlinePayment,
	bookingQuoteRequiresWalletPayment,
} from "./booking-quote-payment"

describe("bookingQuoteRequiresWalletPayment", () => {
	it("requires wallet for remote and hybrid", () => {
		expect(bookingQuoteRequiresWalletPayment("remote")).toBe(true)
		expect(bookingQuoteRequiresWalletPayment("hybrid")).toBe(true)
	})

	it("does not require wallet for in-person (cash allowed)", () => {
		expect(bookingQuoteRequiresWalletPayment("in_person")).toBe(false)
	})

	it("keeps deprecated online alias in sync", () => {
		expect(bookingQuoteRequiresOnlinePayment("remote")).toBe(
			bookingQuoteRequiresWalletPayment("remote")
		)
	})
})

describe("bookingQuoteCashAllowed", () => {
	it("allows cash only for in-person", () => {
		expect(bookingQuoteCashAllowed("in_person")).toBe(true)
		expect(bookingQuoteCashAllowed("remote")).toBe(false)
		expect(bookingQuoteCashAllowed("hybrid")).toBe(false)
	})
})

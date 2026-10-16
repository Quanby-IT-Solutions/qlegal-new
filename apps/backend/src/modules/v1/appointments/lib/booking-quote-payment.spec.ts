import {
	bookingQuoteCashAllowed,
	bookingQuoteRequiresOnlinePayment,
	resolveBilledQuoteAcceptance,
} from "./booking-quote-payment"

describe("resolveBilledQuoteAcceptance", () => {
	it("takes the billed path for a billing-arrangement quote accepted as billed", () => {
		expect(resolveBilledQuoteAcceptance("billing_arrangement", "billed")).toBe("billed")
	})

	it("falls through for paid channels", () => {
		expect(resolveBilledQuoteAcceptance("altpaynet", "online")).toBeNull()
		expect(resolveBilledQuoteAcceptance("external", "cash")).toBeNull()
		expect(resolveBilledQuoteAcceptance(null, undefined)).toBeNull()
	})

	it("rejects billed on a quote that is not on a billing arrangement", () => {
		expect(resolveBilledQuoteAcceptance("altpaynet", "billed")).toEqual({
			error: "This quote is not billed to a billing account",
		})
	})

	it("rejects paying online or in cash for a billing-arrangement quote", () => {
		for (const method of ["online", "cash", undefined]) {
			expect(resolveBilledQuoteAcceptance("billing_arrangement", method)).toEqual({
				error: "This quote is billed to your billing account. Accept it as billed.",
			})
		}
	})
})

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

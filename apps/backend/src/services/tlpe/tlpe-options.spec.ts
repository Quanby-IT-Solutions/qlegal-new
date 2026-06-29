import { pickTlpePaymentOption, type TlpePaymentOption } from "./tlpe-options"

jest.mock("@/config/env.config", () => ({
	env: { TLPE_PAYMENT_OPTION_CODE: "" },
}))

const options: TlpePaymentOption[] = [
	{ code: "opt-mc", value: "MasterCard" },
	{ code: "opt-visa", value: "Visa", image: "https://example.com/visa.png" },
	{ code: "opt-gcash", value: "GCash" },
	{ code: "opt-qrph", value: "QR Ph" },
	{ code: "opt-maya", value: "Maya" },
]

describe("pickTlpePaymentOption", () => {
	it("prefers explicit payment option code from env", () => {
		expect(pickTlpePaymentOption(options, "opt-visa")).toEqual(options[1])
	})

	it("matches explicit code by brand label (case-insensitive)", () => {
		expect(pickTlpePaymentOption(options, "qr ph")).toEqual(options[3])
		expect(pickTlpePaymentOption(options, "MAYA")).toEqual(options[4])
	})

	it("prefers MasterCard when no brand is specified", () => {
		expect(pickTlpePaymentOption(options)?.value).toBe("MasterCard")
	})

	it("does not fall back to MasterCard when an explicit brand cannot be resolved", () => {
		expect(pickTlpePaymentOption(options, "expired-jwt-token")).toBeNull()
	})

	it("falls back to the first option when MasterCard is unavailable", () => {
		const withoutMc = options.filter(o => o.value !== "MasterCard")
		expect(pickTlpePaymentOption(withoutMc)?.value).toBe("Visa")
	})

	it("returns null when no options are available", () => {
		expect(pickTlpePaymentOption([])).toBeNull()
	})
})

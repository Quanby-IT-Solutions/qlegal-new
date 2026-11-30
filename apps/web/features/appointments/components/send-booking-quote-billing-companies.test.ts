import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("send booking quote client payment choice", () => {
	const source = readFileSync(join(__dirname, "send-booking-quote-dialog.tsx"), "utf8").replace(
		/\r\n/g,
		"\n"
	)

	it("leaves the channel open and lets the ENP configure direct-payment details", () => {
		expect(source).toContain("useEnpExternalPaymentSetup({")
		expect(source).toContain("externalPaymentSetup.resolve()")
		expect(source).toContain("<EnpClientPaymentOptionsPreview")
		expect(source).toContain("<EnpExternalPaymentSetupFields")
		expect(source).not.toContain("QuotePaymentChannelFields")
		expect(source).not.toContain("useAvailableBillingCompaniesQuery")
	})
})

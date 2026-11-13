import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("send booking quote available companies", () => {
	const source = readFileSync(join(__dirname, "send-booking-quote-dialog.tsx"), "utf8").replace(
		/\r\n/g,
		"\n"
	)

	it("loads companies for appointment.enpId and uses canInlineGrant from the API", () => {
		expect(source).toContain("appointment?.enpId")
		expect(source).toContain("useAvailableBillingCompaniesQuery(\n\t\topen && Boolean(quoteEnpId),\n\t\tquoteEnpId")
		expect(source).toContain("canInlineGrant = availableCompaniesQ.data?.canInlineGrant === true")
		expect(source).toContain("allowInlineGrant={canInlineGrant}")
		expect(source).not.toContain("allowInlineGrant={!profileQ.data?.firmBranding}")
	})
})

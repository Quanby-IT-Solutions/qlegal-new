import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const source = readFileSync(join(__dirname, "send-review-quote-dialog.tsx"), "utf8")

describe("Send quote: secretary uses the acting ENP's payment setup", () => {
	it("prefills direct-payment details from the acting ENP for a secretary", () => {
		expect(source).toContain('const viewerIsSecretary = profileQ.data?.role === "secretary"')
		expect(source).toContain("? request?.quoteEnpExternalPaymentDetails")
		expect(source).toContain(": profileQ.data?.externalPaymentDetails")
	})

	it("gates the PayMongo option on the acting ENP's link for a secretary", () => {
		expect(source).toContain(
			"const paymongoAvailable = viewerIsSecretary ? request?.quoteEnpPaymongoEnabled === true : true"
		)
		expect(source).toContain("paymongoAvailable={paymongoAvailable}")
	})

	it("passes the on-behalf marker to the signers card", () => {
		expect(source).toContain("uploadedOnBehalf={Boolean(request?.uploadedOnBehalfOfClient)}")
	})
})

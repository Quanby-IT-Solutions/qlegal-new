import { buildNotarizedPdfDeliveryEmail } from "./notarized-pdf-delivery-email"

describe("buildNotarizedPdfDeliveryEmail", () => {
	it("omits document passwords even when a legacy password arg is passed", () => {
		const mail = buildNotarizedPdfDeliveryEmail({
			documentTitle: "Affidavit",
			enpName: "Atty. Jane Doe",
			documentPassword: "abc123XYZ789",
		})

		expect(mail.text).not.toContain("Document password:")
		expect(mail.text).not.toContain("abc123XYZ789")
		expect(mail.html).not.toContain("Document password:")
		expect(mail.html).not.toContain("abc123XYZ789")
	})

	it("includes a public verify link without a password", () => {
		const mail = buildNotarizedPdfDeliveryEmail({
			documentTitle: "Affidavit",
			enpName: "Atty. Jane Doe",
			verifyUrl: "https://example.com/verify/abc",
		})

		expect(mail.text).toContain("Public verification page: https://example.com/verify/abc")
		expect(mail.html).toContain("https://example.com/verify/abc")
		expect(mail.text).not.toContain("Document password:")
	})
})

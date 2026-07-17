import { buildNotarizedPdfDeliveryEmail } from "./notarized-pdf-delivery-email"

describe("buildNotarizedPdfDeliveryEmail", () => {
	it("includes document password for principal delivery", () => {
		const mail = buildNotarizedPdfDeliveryEmail({
			documentTitle: "Affidavit",
			enpName: "Atty. Jane Doe",
			documentPassword: "abc123XYZ789",
		})

		expect(mail.text).toContain("Document password: abc123XYZ789")
		expect(mail.html).toContain("abc123XYZ789")
	})

	it("omits password block when not provided", () => {
		const mail = buildNotarizedPdfDeliveryEmail({
			documentTitle: "Affidavit",
			enpName: "Atty. Jane Doe",
		})

		expect(mail.text).not.toContain("Document password:")
		expect(mail.html).not.toContain("Document password:")
	})
})

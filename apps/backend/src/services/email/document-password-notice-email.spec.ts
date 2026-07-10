import { buildDocumentPasswordNoticeEmail } from "./document-password-notice-email"

describe("buildDocumentPasswordNoticeEmail", () => {
	it("includes the document password in subject and body", () => {
		const mail = buildDocumentPasswordNoticeEmail({
			documentTitle: "Affidavit of Loss",
			enpName: "Atty. Jane Doe",
			documentPassword: "abc123XYZ789",
		})

		expect(mail.subject).toContain("Document password")
		expect(mail.text).toContain("abc123XYZ789")
		expect(mail.html).toContain("abc123XYZ789")
	})
})

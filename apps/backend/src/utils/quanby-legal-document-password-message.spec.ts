import {
	buildDocumentPasswordDmBody,
	isQuanbyLegalSystemMessageBody,
} from "./quanby-legal-document-password-message"

describe("quanby-legal-document-password-message", () => {
	it("formats the document password DM body", () => {
		expect(buildDocumentPasswordDmBody("Affidavit of Loss", "abc123XYZ789")).toBe(
			"Affidavit of Loss — Document password: abc123XYZ789"
		)
	})

	it("detects document password messages", () => {
		const body = buildDocumentPasswordDmBody("Affidavit of Loss", "pass")
		expect(isQuanbyLegalSystemMessageBody(body)).toBe(true)
		expect(isQuanbyLegalSystemMessageBody("hello")).toBe(false)
	})
})

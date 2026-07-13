import {
	buildDocumentPasswordDmBody,
	isQuanbyLegalSystemMessageBody,
} from "./quanby-legal-document-password-message"

describe("quanby-legal-document-password-message", () => {
	it("formats the document password DM body", () => {
		expect(buildDocumentPasswordDmBody("Affidavit of Loss", "abc123XYZ789")).toBe(
			"Affidavit of Loss\nDocument password: abc123XYZ789"
		)
	})

	it("includes REN notarization mode and pre-signed status", () => {
		expect(
			buildDocumentPasswordDmBody("Affidavit of Loss", "abc123XYZ789", {
				notarizationMode: "REN",
				isPreSigned: true,
			})
		).toBe(
			"Affidavit of Loss\n" +
				"Document password: abc123XYZ789\n" +
				"Notarization mode: REN (Remote Electronic Notarization)\n" +
				"Signing: Pre-signed document"
		)
	})

	it("includes IEN notarization mode and live signing status", () => {
		expect(
			buildDocumentPasswordDmBody("Affidavit of Loss", "abc123XYZ789", {
				notarizationMode: "IEN",
				isPreSigned: false,
			})
		).toBe(
			"Affidavit of Loss\n" +
				"Document password: abc123XYZ789\n" +
				"Notarization mode: IEN (In-Person Electronic Notarization)\n" +
				"Signing: Live signing"
		)
	})

	it("detects document password messages", () => {
		const body = buildDocumentPasswordDmBody("Affidavit of Loss", "pass")
		expect(isQuanbyLegalSystemMessageBody(body)).toBe(true)
		expect(isQuanbyLegalSystemMessageBody("hello")).toBe(false)
	})
})

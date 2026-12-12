import {
	buildDocumentPasswordDmBody,
	buildDocumentReadyDmBody,
	isQuanbyLegalSystemMessageBody,
} from "./quanby-legal-document-password-message"

describe("quanby-legal-document-password-message", () => {
	it("formats the document-ready DM body without a password", () => {
		expect(buildDocumentReadyDmBody("Affidavit of Loss")).toBe(
			"Notarized document ready\n" +
				"Affidavit of Loss\n" +
				"Sign in to Quanby Legal and open Signed to view or download it."
		)
	})

	it("includes REN notarization mode and pre-signed status", () => {
		expect(
			buildDocumentReadyDmBody("Affidavit of Loss", {
				notarizationMode: "REN",
				isPreSigned: true,
			})
		).toBe(
			"Notarized document ready\n" +
				"Affidavit of Loss\n" +
				"Notarization mode: REN (Remote Electronic Notarization)\n" +
				"Signing: Pre-signed document\n" +
				"Sign in to Quanby Legal and open Signed to view or download it."
		)
	})

	it("includes IEN notarization mode and live signing status", () => {
		expect(
			buildDocumentReadyDmBody("Affidavit of Loss", {
				notarizationMode: "IEN",
				isPreSigned: false,
			})
		).toBe(
			"Notarized document ready\n" +
				"Affidavit of Loss\n" +
				"Notarization mode: IEN (In-Person Electronic Notarization)\n" +
				"Signing: Live signing\n" +
				"Sign in to Quanby Legal and open Signed to view or download it."
		)
	})

	it("deprecated password builder omits the password", () => {
		expect(buildDocumentPasswordDmBody("Affidavit of Loss", "abc123XYZ789")).toBe(
			buildDocumentReadyDmBody("Affidavit of Loss")
		)
	})

	it("detects document-ready and legacy password messages", () => {
		const body = buildDocumentReadyDmBody("Affidavit of Loss")
		expect(isQuanbyLegalSystemMessageBody(body)).toBe(true)
		expect(isQuanbyLegalSystemMessageBody("Affidavit\nDocument password: secret")).toBe(true)
		expect(isQuanbyLegalSystemMessageBody("hello")).toBe(false)
	})
})

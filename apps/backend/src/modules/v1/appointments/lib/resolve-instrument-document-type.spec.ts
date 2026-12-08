import {
	isSessionRecordingDocumentType,
	resolveInstrumentDocumentType,
} from "./resolve-instrument-document-type"

describe("resolveInstrumentDocumentType", () => {
	it("keeps the quote instrument, including an Other title, ahead of the request title", () => {
		expect(
			resolveInstrumentDocumentType({
				documentType: "Contract Affecting Land",
				reviewRequestTitle: "Affidavit of Loss",
				appointmentTitle: "Affidavit of Loss",
				fallbackTitle: "upload.pdf",
			})
		).toBe("Contract Affecting Land")
	})

	it("falls back to the request title when the file has no instrument name", () => {
		expect(
			resolveInstrumentDocumentType({
				documentType: "deed.pdf",
				reviewRequestTitle: "Deed of Absolute Sale",
				fallbackTitle: "deed.pdf",
			})
		).toBe("Deed of Absolute Sale")
	})

	it("treats SESSION_RECORDING as a non-instrument document type", () => {
		expect(isSessionRecordingDocumentType("SESSION_RECORDING")).toBe(true)
		expect(isSessionRecordingDocumentType("  SESSION_RECORDING  ")).toBe(true)
		expect(isSessionRecordingDocumentType("Quitclaim")).toBe(false)
		expect(
			resolveInstrumentDocumentType({
				documentType: "SESSION_RECORDING",
				reviewRequestTitle: "Quitclaim",
			})
		).toBe("Quitclaim")
	})
})

import { idVerificationLabel } from "./id-verification-label"

describe("id verification label", () => {
	it("uses an ENP profile when the affiant has no client profile", () => {
		expect(
			idVerificationLabel({
				clientGovernmentIdType: null,
				enpGovernmentIdType: "phl_dl",
			})
		).toBe("LTO Driver's License")
	})

	it("prefers the client profile over the ENP profile", () => {
		expect(
			idVerificationLabel({
				clientGovernmentIdType: "passport",
				enpGovernmentIdType: "phl_dl",
			})
		).toBe("Philippine Passport")
	})

	it("falls back to the stored HyperVerge document type, then OCR", () => {
		expect(
			idVerificationLabel({
				clientGovernmentIdType: null,
				enpGovernmentIdType: null,
				hypervergeRaw: { documentType: "philsys" },
			})
		).toBe("Philippine National ID")
		expect(
			idVerificationLabel({
				ocr: { mergedFields: { idType: "Philippine Postal ID" } },
			})
		).toBe("Philippine Postal ID")
	})
})

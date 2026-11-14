import { readIdNumberFromOcrJson } from "./read-id-number-from-ocr-json"

describe("readIdNumberFromOcrJson (QUA-621)", () => {
	it("reads a flat idNumber", () => {
		expect(readIdNumberFromOcrJson({ idNumber: "CRN-2026-00012345" })).toBe("CRN-2026-00012345")
	})

	it("reads the number from HyperVerge module fields", () => {
		expect(
			readIdNumberFromOcrJson({
				modules: [{ fieldsExtracted: { idNumber: "P1234567A", fullName: "Liza Cruz" } }],
			})
		).toBe("P1234567A")
	})

	it("reads merged fields", () => {
		expect(readIdNumberFromOcrJson({ mergedFields: { idNumber: "N01-23-456789" } })).toBe(
			"N01-23-456789"
		)
	})

	it("returns null when nothing usable is stored", () => {
		expect(readIdNumberFromOcrJson(null)).toBeNull()
		expect(readIdNumberFromOcrJson("x")).toBeNull()
		expect(readIdNumberFromOcrJson([])).toBeNull()
		expect(
			readIdNumberFromOcrJson({ modules: [{ fieldsExtracted: { fullName: "A" } }] })
		).toBeNull()
		expect(readIdNumberFromOcrJson({ idNumber: "   " })).toBeNull()
	})
})

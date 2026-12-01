import { PDFDocument, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { CERTIFICATE_V11 } from "./certificate-layout-v11.js"
import { fitSignerCellLines } from "./certificate-v11-render.js"
import { signerIdentityText } from "./certificate-values.js"

describe("fitSignerCellLines (v11 ID table)", () => {
	it("keeps a PhilSys-length identity number intact by wrapping before ID Number:", async () => {
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.TimesRoman)
		const size = CERTIFICATE_V11.table.bodySize
		const edges = CERTIFICATE_V11.table.columnEdges
		const maxWidth = edges[2]! - edges[1]! - CERTIFICATE_V11.table.bodyPadX - 3

		const idNumber = "4352-7934-1234-5678"
		const identity = signerIdentityText("Philippine National ID", idNumber, 11)
		expect(font.widthOfTextAtSize(identity, size)).toBeGreaterThan(maxWidth)

		const lines = fitSignerCellLines(identity, font, size, maxWidth)
		expect(lines.length).toBe(2)
		expect(lines[0]).toBe("Philippine National ID")
		expect(lines[1]).toBe(`ID Number: ${idNumber}`)
		expect(lines.join(" ")).not.toContain("...")
		expect(lines.join(" ")).toContain(idNumber)
	})

	it("leaves a short identity on one line", async () => {
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.TimesRoman)
		const size = CERTIFICATE_V11.table.bodySize
		const edges = CERTIFICATE_V11.table.columnEdges
		const maxWidth = edges[2]! - edges[1]! - CERTIFICATE_V11.table.bodyPadX - 3

		const identity = signerIdentityText("Passport", "P1234567", 11)
		expect(fitSignerCellLines(identity, font, size, maxWidth)).toEqual([identity])
	})
})

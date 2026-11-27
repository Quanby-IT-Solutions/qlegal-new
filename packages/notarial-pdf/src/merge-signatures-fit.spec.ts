/**
 * T-015 MED-2: printed text/date field values stay strictly inside their field box, however
 * long (up to the 500 characters the seal accepts).
 */

import { PDFDocument, StandardFonts } from "pdf-lib"

import {
	FIT_TEXT_MIN_SIZE,
	fitTextToBox,
	mergeSignatures,
	type SignatureToMerge,
} from "./merge-signatures.js"
import { extractPdfText } from "./testing/pdf-text.js"

async function helveticaMeasure() {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	return (text: string, size: number) => font.widthOfTextAtSize(text, size)
}

const LONG = Array.from({ length: 60 }, (_, i) => `word${i}`)
	.join(" ")
	.padEnd(500, "x")
	.slice(0, 500)

describe("fitTextToBox", () => {
	it("returns null when the text already fits, so the original call is kept", async () => {
		const measure = await helveticaMeasure()
		expect(fitTextToBox("May 1, 2026", measure, 200, 24, 16.8)).toBeNull()
	})

	it("shrinks a slightly long value onto one line inside the box", async () => {
		const measure = await helveticaMeasure()
		const layout = fitTextToBox("Juan Dela Cruz y Santos", measure, 120, 24, 16.8)
		expect(layout?.lines).toHaveLength(1)
		expect(layout!.size).toBeGreaterThanOrEqual(FIT_TEXT_MIN_SIZE)
		expect(measure(layout!.lines[0]!.text, layout!.size)).toBeLessThanOrEqual(120)
	})

	it("wraps and clips a 500-character value strictly inside the box", async () => {
		const measure = await helveticaMeasure()
		const width = 150
		const height = 30
		const layout = fitTextToBox(LONG, measure, width, height, 21)
		expect(layout).not.toBeNull()
		expect(layout!.size).toBe(FIT_TEXT_MIN_SIZE)
		expect(layout!.lines.length).toBeGreaterThan(1)
		for (const line of layout!.lines) {
			expect(measure(line.text, layout!.size)).toBeLessThanOrEqual(width)
			expect(line.y).toBeGreaterThanOrEqual(0)
			expect(line.y + layout!.size).toBeLessThanOrEqual(height)
		}
		expect(layout!.lines.at(-1)!.text.endsWith("\u2026")).toBe(true)
		expect(layout!.lines.map(line => line.text).join(" ").length).toBeLessThan(LONG.length)
	})

	it("breaks a single unbroken word wider than the box", async () => {
		const measure = await helveticaMeasure()
		const layout = fitTextToBox("x".repeat(500), measure, 40, 60, 12)
		for (const line of layout!.lines) {
			expect(measure(line.text, layout!.size)).toBeLessThanOrEqual(40)
		}
	})
})

describe("mergeSignatures fitToBox", () => {
	it("draws a 500-character field value without overflowing the page", async () => {
		const doc = await PDFDocument.create()
		doc.addPage([300, 400])
		const original = Buffer.from(await doc.save())
		const field: SignatureToMerge = {
			id: "text-1",
			signatureValue: LONG,
			signatureType: "typed",
			x: 200,
			y: 380,
			width: 90,
			height: 18,
			pageNumber: 1,
			fitToBox: true,
		}
		const result = await mergeSignatures(original, [field])
		expect(result.skipped).toEqual([])
		expect(result.merged).toBe(1)
		const text = await extractPdfText(result.bytes)
		expect(text).toContain("word0")
		// Clipped: the tail of the 500-character value is not printed.
		expect(text).not.toContain("word59")
	})
})

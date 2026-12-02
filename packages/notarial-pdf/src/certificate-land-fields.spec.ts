/**
 * QLegal host patch: the Contract Affecting Land certificate's auto-placed
 * fields. The four text fields sit on the printed blanks wherever the clause
 * wraps them, and one rotated signature box per principal and per witness sits in the wide,
 * empty left margin. Nothing here is printed. Fixture people are fake.
 */

import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { CERTIFICATE_CLAUSE_KEYS } from "@repo/qsign-contracts/jurat-layout"

import {
	LAND_BLANK_KEYS,
	LAND_MARGIN_SIGNATURE,
	landBlankFieldBoxes,
	landMarginSignatureFieldBoxes,
	type CertificateFieldBox,
} from "./certificate-land-fields.js"
import { wideLeftMarginWidth } from "./certificate-layout-v11.js"
import { certificateLayout, certificateRects, type Rect } from "./certificate-layout.js"
import { A4_PAGE_HEIGHT } from "./frame-geometry.js"
import { mergeSignatures } from "./merge-signatures.js"
import { composeCertificateTemplate } from "./render-certificate-template.js"
import { prefill } from "./testing/certificate-fixtures.js"
import { measurePdfStyleAllPages, type TextRun } from "./testing/pdf-style.js"
import { extractPdfText } from "./testing/pdf-text.js"

const LAND = "ACKNOWLEDGMENT_LAND" as const
const PEOPLE = ["Pedro Santos", "Maria dela Cruz", "Juan dela Cruz", "Ana Reyes"]

async function composeLand(count: number, extra: { clauseOverride?: string } = {}) {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.TimesRoman)
	pdf.addPage([595, 842]).drawText("Deed", { x: 72, y: 700, size: 12, font, color: rgb(0, 0, 0) })
	const people = PEOPLE.slice(0, count)
	const layout = certificateLayout(11, people.length, LAND)
	const fill = {
		...prefill(people),
		clauseFacts: { totalPages: 2, parcels: 1, signerCount: people.length },
		...extra,
	}
	await composeCertificateTemplate(pdf, layout, fill)
	return { bytes: await pdf.save({ useObjectStreams: false }), layout, fill }
}

/** Page-space (bottom-origin) rect of a signing-field box. */
const onPage = (box: CertificateFieldBox): Rect => ({
	x: box.x,
	y: A4_PAGE_HEIGHT - box.y - box.height,
	width: box.width,
	height: box.height,
})

const overlaps = (a: Rect, b: Rect) =>
	a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

async function blankRuns(bytes: Uint8Array): Promise<{ lines: TextRun[]; numbers: TextRun[] }> {
	const page = (await measurePdfStyleAllPages(bytes))[1]!
	return {
		lines: page.runs.filter(run => /^_+$/.test(run.text.trim())),
		numbers: page.runs.filter(run => /^\(_+\)$/.test(run.text.trim())),
	}
}

describe("the land certificate's four text fields", () => {
	it("sit on the printed blanks, line wrapping and justification included", async () => {
		const times = await (await PDFDocument.create()).embedFont(StandardFonts.TimesRoman)
		// One principal prints the singular wording, more the plural: the blanks wrap differently.
		for (const count of [1, 2, 4]) {
			const { bytes, layout, fill } = await composeLand(count)
			const boxes = await landBlankFieldBoxes(layout, fill)
			expect(boxes.map(box => box.key)).toEqual(LAND_BLANK_KEYS)
			const { lines, numbers } = await blankRuns(bytes)
			expect(lines).toHaveLength(2)
			expect(numbers).toHaveLength(2)
			const printed = [lines[0]!, numbers[0]!, lines[1]!, numbers[1]!]
			boxes.forEach((box, index) => {
				const run = printed[index]!
				const rect = onPage(box)
				expect(box.rotation).toBe(0)
				// The bottom is just under the printed baseline, the box over the glyphs.
				expect(run.y - rect.y).toBeGreaterThan(1.5)
				expect(run.y - rect.y).toBeLessThan(2.5)
				expect(rect.y + rect.height).toBeGreaterThan(run.y + run.size * 0.6)
				const text = run.text.trim()
				const width = times.widthOfTextAtSize(text, run.size)
				if (/^_+$/.test(text)) {
					expect(rect.x).toBeCloseTo(run.x, 1)
					expect(rect.width).toBeCloseTo(width, 1)
				} else {
					// Inside the printed parentheses, never over them.
					const open = times.widthOfTextAtSize("(", run.size)
					expect(rect.x).toBeCloseTo(run.x + open, 1)
					expect(rect.x + rect.width).toBeCloseTo(run.x + width - open, 1)
				}
				// Nothing else of the body under it but the blank.
				for (const other of Object.values(certificateRects(layout))) {
					if (other === layout.rects.clauseClosing || other === layout.rects.swornDate) continue
					expect(overlaps(rect, other), `${box.key} ${JSON.stringify(other)}`).toBe(false)
				}
			})
		}
	})

	it("print the ENP's words on the lines and the figures inside the parentheses", async () => {
		const { bytes, layout, fill } = await composeLand(2)
		const boxes = await landBlankFieldBoxes(layout, fill)
		const values = {
			pages_text: "three",
			pages_number: "3",
			parcels_text: "twelve",
			parcels_number: "12",
		}
		const merged = await mergeSignatures(
			bytes,
			boxes.map(box => ({
				id: box.key,
				signatureValue: values[box.key],
				signatureType: "typed" as const,
				x: box.x,
				y: box.y,
				width: box.width,
				height: box.height,
				pageNumber: 2,
				rotation: 0 as const,
				fitToBox: true,
			}))
		)
		expect(merged.skipped).toEqual([])
		const text = extractPdfText(Buffer.from(merged.bytes)).replace(/\s+/g, " ")
		expect(text).toContain("three")
		expect(text).toContain("twelve")
		const { numbers } = await blankRuns(merged.bytes)
		const page = (await measurePdfStyleAllPages(merged.bytes))[1]!
		const times = await (await PDFDocument.create()).embedFont(StandardFonts.TimesRoman)
		for (const [figure, paren] of [
			["3", numbers[0]!],
			["12", numbers[1]!],
		] as const) {
			const run = page.runs.find(candidate => candidate.text.trim() === figure)!
			expect(run).toBeDefined()
			const open = times.widthOfTextAtSize("(", paren.size)
			const close = paren.x + times.widthOfTextAtSize(paren.text.trim(), paren.size) - open
			expect(run.x).toBeGreaterThanOrEqual(paren.x + open - 0.01)
			const width = (
				await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica)
			).widthOfTextAtSize(figure, run.size)
			expect(run.x + width).toBeLessThanOrEqual(close + 0.01)
		}
	})

	it("are not placed for custom wording or for any other act", async () => {
		const { layout, fill } = await composeLand(2, { clauseOverride: "Custom wording." })
		expect(await landBlankFieldBoxes(layout, fill)).toEqual([])
		for (const clause of CERTIFICATE_CLAUSE_KEYS.filter(key => key !== LAND)) {
			expect(await landBlankFieldBoxes(certificateLayout(11, 2, clause)), clause).toEqual([])
		}
	})
})

describe("the land certificate's margin signatures", () => {
	it("one rotated box per party, inside the empty margin, top to bottom", () => {
		const margin = wideLeftMarginWidth()
		for (const count of [1, 2, 3, 6]) {
			const layout = certificateLayout(11, count, LAND)
			const boxes = landMarginSignatureFieldBoxes(layout, count)
			expect(boxes).toHaveLength(count)
			const body = Object.values(certificateRects(layout))
			boxes.forEach((box, index) => {
				expect(box.rotation).toBe(270)
				expect(box.x).toBe(LAND_MARGIN_SIGNATURE.x0)
				expect(box.x + box.width).toBeLessThanOrEqual(margin - 4 + 1e-9)
				expect(box.height).toBeGreaterThan(box.width)
				expect(box.height).toBeLessThanOrEqual(LAND_MARGIN_SIGNATURE.maxHeight)
				expect(box.y).toBeGreaterThanOrEqual(A4_PAGE_HEIGHT - layout.bounds.top)
				expect(box.y + box.height).toBeLessThanOrEqual(A4_PAGE_HEIGHT - layout.bounds.bottom)
				for (const rect of body) expect(overlaps(onPage(box), rect)).toBe(false)
				const next = boxes[index + 1]
				if (next) expect(next.y).toBeGreaterThanOrEqual(box.y + box.height)
			})
		}
	})

	it("none without parties or on a layout without the wide margin", () => {
		expect(landMarginSignatureFieldBoxes(certificateLayout(11, 2, LAND), 0)).toEqual([])
		expect(landMarginSignatureFieldBoxes(certificateLayout(11, 2, "ACKNOWLEDGMENT"), 2)).toEqual([])
	})
})

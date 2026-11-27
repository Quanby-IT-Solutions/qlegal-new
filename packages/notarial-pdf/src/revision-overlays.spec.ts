/**
 * T-015 host patches: text overlays, seal-card overrides, the revision notice and the draft
 * watermark. Expected user-space points are derived from the displayed-space box through the
 * page's own /Rotate + CropBox mapping, worked out per case below.
 */
import { degrees, PDFDocument } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { CERTIFICATE_REFERENCE_LAYOUT_VERSION } from "./certificate-layout.js"
import {
	notarialPageLayouts,
	placedSealCard,
	stampNotarialDocumentPages,
} from "./document-page-frame.js"
import { pageFrameView } from "./frame-placement.js"
import {
	DRAFT_WATERMARK_TEXT,
	drawRevisionNotice,
	drawTextOverlays,
	layoutTextOverlay,
	standaloneHelvetica,
	unsupportedWinAnsiCharacters,
	watermarkDraft,
} from "./revision-overlays.js"
import { measurePdfStyleAllPages } from "./testing/pdf-style.js"
import { extractPdfText } from "./testing/pdf-text.js"

type Case = {
	name: string
	rotate: 0 | 90 | 180 | 270
	crop?: { x: number; y: number; width: number; height: number }
}

const CASES: Case[] = [
	{ name: "upright", rotate: 0 },
	{ name: "rotate 90", rotate: 90 },
	{ name: "rotate 180", rotate: 180 },
	{ name: "rotate 270", rotate: 270 },
	{ name: "CropBox offset", rotate: 0, crop: { x: 40, y: 60, width: 500, height: 700 } },
]

/** Visual (top-left origin) point -> user space, by the PDF rules for /Rotate and CropBox. */
function expectedUserPoint(
	c: Case,
	media: { width: number; height: number },
	visual: { x: number; yFromBottom: number }
): [number, number] {
	const crop = c.crop ?? { x: 0, y: 0, width: media.width, height: media.height }
	const { x, yFromBottom: y } = visual
	if (c.rotate === 90) return [crop.x + crop.width - y, crop.y + x]
	if (c.rotate === 180) return [crop.x + crop.width - x, crop.y + crop.height - y]
	if (c.rotate === 270) return [crop.x + y, crop.y + crop.height - x]
	return [crop.x + x, crop.y + y]
}

async function pageFor(c: Case) {
	const pdf = await PDFDocument.create()
	const page = pdf.addPage([595, 842])
	if (c.crop) page.setCropBox(c.crop.x, c.crop.y, c.crop.width, c.crop.height)
	page.setRotation(degrees(c.rotate))
	return pdf
}

describe("T-015 drawTextOverlays", () => {
	for (const c of CASES) {
		it(`places the first line at the box's displayed top-left (${c.name})`, async () => {
			const pdf = await pageFor(c)
			const view = pageFrameView(pdf.getPage(0))
			const overlay = {
				id: "o1",
				page: 1,
				x: 50,
				y: 80,
				width: 200,
				height: 40,
				text: "Corrected",
				fontSize: 10,
			}
			const result = await drawTextOverlays(pdf, [overlay])
			expect(result.overflowIds).toEqual([])
			const bytes = await pdf.save({ useObjectStreams: false })
			const [style] = await measurePdfStyleAllPages(bytes)
			const run = style!.runs.find(r => r.text.includes("Corrected"))
			expect(run).toBeDefined()
			// padding 2pt, baseline one font size below the padded top
			const visual = { x: 52, yFromBottom: view.visualHeight - 80 - 2 - 10 }
			const [ex, ey] = expectedUserPoint(c, { width: 595, height: 842 }, visual)
			expect(run!.x).toBeCloseTo(ex, 1)
			expect(run!.y).toBeCloseTo(ey, 1)
			expect(run!.size).toBeCloseTo(10, 1)
		})
	}

	it("wraps inside the box and reports overflow instead of clipping", async () => {
		const font = await standaloneHelvetica()
		const fits = layoutTextOverlay(
			{ width: 70, height: 60, text: "one two three four five six", fontSize: 10 },
			font
		)
		expect(fits.lines.length).toBeGreaterThan(1)
		expect(fits.overflows).toBe(false)
		const tooTall = layoutTextOverlay(
			{ width: 60, height: 14, text: "one two three four five six", fontSize: 10 },
			font
		)
		expect(tooTall.overflows).toBe(true)
		const longWord = layoutTextOverlay(
			{ width: 30, height: 200, text: "Supercalifragilistic", fontSize: 10 },
			font
		)
		expect(longWord.overflows).toBe(true)
	})

	it("refuses characters Helvetica cannot encode, and keeps ñ / é", async () => {
		const font = await standaloneHelvetica()
		expect(unsupportedWinAnsiCharacters("Señor José Ñiño", font)).toEqual([])
		expect(unsupportedWinAnsiCharacters("ok 😀 漢字 😀", font)).toEqual(["😀", "漢", "字"])
	})
})

describe("T-015 seal-card overrides", () => {
	async function stamped(
		layoutVersion: number,
		extra: Partial<Parameters<typeof stampNotarialDocumentPages>[1]> = {}
	) {
		const pdf = await PDFDocument.create()
		pdf.addPage([595, 842])
		pdf.addPage([595, 842])
		pdf.addPage([595, 842]) // certificate
		await stampNotarialDocumentPages(pdf, {
			layoutVersion,
			notary: { name: "Atty. Test Notary", rollNumber: "10001" },
			commissionUrl: "",
			totalPages: 3,
			certificatePages: 1,
			...extra,
		})
		return measurePdfStyleAllPages(await pdf.save({ useObjectStreams: false }))
	}

	function cardText(page: { runs: { text: string; x: number; y: number }[] }) {
		return page.runs.find(r => r.text.includes("Electronic Notary Public"))
	}

	it("moves only the overridden page's card, same size, and never the certificate", async () => {
		const base = await stamped(CERTIFICATE_REFERENCE_LAYOUT_VERSION)
		const moved = await stamped(CERTIFICATE_REFERENCE_LAYOUT_VERSION, {
			sealCards: { 2: { x: 40, y: 100 }, 3: { x: 10, y: 10 } },
		})
		const before1 = cardText(base[0]!)
		const after1 = cardText(moved[0]!)
		expect(after1!.x).toBeCloseTo(before1!.x, 3)
		expect(after1!.y).toBeCloseTo(before1!.y, 3)
		const before2 = cardText(base[1]!)
		const after2 = cardText(moved[1]!)
		expect(after2!.x).toBeLessThan(before2!.x)
		expect(after2!.y).toBeGreaterThan(before2!.y)
		// The certificate page has no card either way.
		expect(cardText(moved[2]!)).toBeUndefined()
	})

	it("leaves every content card off with includeSealCards: false", async () => {
		const off = await stamped(CERTIFICATE_REFERENCE_LAYOUT_VERSION, { includeSealCards: false })
		expect(cardText(off[0]!)).toBeUndefined()
		expect(cardText(off[1]!)).toBeUndefined()
		// The header page label still draws.
		expect(off[0]!.runs.some(r => r.text.includes("Page 1 of 3"))).toBe(true)
	})

	it("ignores overrides on a v10 package (no stamped pages at all)", async () => {
		const v10 = await stamped(10, { sealCards: { 1: { x: 10, y: 10 } } })
		expect(v10.every(page => page.runs.length === 0)).toBe(true)
	})

	it("clamps an override inside the displayed page", () => {
		const card = { x: 300, y: 6, width: 200, height: 50 }
		const view = { visualWidth: 595, visualHeight: 842 }
		expect(placedSealCard(card, { x: -50, y: -20 }, view)).toEqual({
			x: 0,
			y: 842 - 50,
			width: 200,
			height: 50,
		})
		expect(placedSealCard(card, { x: 9999, y: 9999 }, view)).toEqual({
			x: 395,
			y: 0,
			width: 200,
			height: 50,
		})
		expect(placedSealCard(card, undefined, view)).toBe(card)
	})

	it("reports page layouts with movable cards on v11 content pages only", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([595, 842])
		pdf.addPage([842, 595])
		pdf.addPage([595, 842])
		const v11 = await notarialPageLayouts(pdf, {
			layoutVersion: CERTIFICATE_REFERENCE_LAYOUT_VERSION,
			totalPages: 3,
			certificatePages: 1,
		})
		expect(v11.map(p => [p.page, p.isCertificate, p.sealCardMovable])).toEqual([
			[1, false, true],
			[2, false, true],
			[3, true, false],
		])
		const card = v11[0]!.sealCardDefault!
		// Bottom-right corner, 6pt in, measured from the top.
		expect(card.x + card.width).toBeCloseTo(595 - 6, 3)
		expect(card.y + card.height).toBeCloseTo(842 - 6, 3)
		const v10 = await notarialPageLayouts(pdf, {
			layoutVersion: 10,
			totalPages: 3,
			certificatePages: 1,
		})
		expect(v10.every(p => !p.sealCardMovable && p.sealCardDefault === null)).toBe(true)
	})
})

describe("T-015 revision notice and watermark", () => {
	it("draws the notice on the certificate page only", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([595, 842])
		pdf.addPage([595, 842])
		await drawRevisionNotice(pdf, {
			notice: "Corrected copy · Revision 1 · supersedes QS-AAAAA-BBBBB",
			certificatePages: 1,
			layoutVersion: CERTIFICATE_REFERENCE_LAYOUT_VERSION,
		})
		const pages = await measurePdfStyleAllPages(await pdf.save({ useObjectStreams: false }))
		expect(pages[0]!.runs).toHaveLength(0)
		expect(pages[1]!.runs.some(r => r.text.includes("supersedes QS-AAAAA-BBBBB"))).toBe(true)
	})

	it("watermarks every page", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([595, 842])
		pdf.addPage([842, 595]).setRotation(degrees(90))
		const bytes = await watermarkDraft(await pdf.save())
		const text = extractPdfText(Buffer.from(bytes))
		const count = text.split("\n").filter(line => line.includes("DRAFT REVISION")).length
		expect(count).toBe(2)
		expect(DRAFT_WATERMARK_TEXT).toBe("DRAFT REVISION – NOT VALID")
	})
})

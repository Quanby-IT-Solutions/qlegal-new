/**
 * The JuanNotario footer note: two small lines on the left of every uploaded page's footer,
 * never on the certificate, and nothing at all when the option is absent.
 *
 * Geometry is the owner-approved sample (`sample-affidavit-juannotario-footer.pdf`): 6pt
 * Helvetica-metric text, left edge 36pt, the two lines centred on the seal card's middle.
 */

import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import {
	DFA_FOOTER_NOTE,
	enpCommissionVerifyUrl,
	FOOTER_NOTE_FRAME,
	footerNoteLayout,
	JUANNOTARIO_FOOTER_NOTE,
	PRC_FOOTER_NOTE,
	REFERENCE_FRAME,
	referenceDocumentCard,
	stampNotarialDocumentPages,
	type DocumentPageStamp,
} from "./document-page-frame.js"
import { extractPdfText } from "./testing/pdf-text.js"

const NOTARY = { name: "Ada Lovelace", rollNumber: "10001" }
const COMMISSION_URL = enpCommissionVerifyUrl(
	"https://verify.example.test/doc/FAKE-100",
	"FAKE-01",
	NOTARY.rollNumber
)
const A4: [number, number] = [595.92, 842.88]

/** Two uploaded pages and a one-page "certificate", with fixed metadata so saves are comparable. */
async function stamped(extra: Partial<DocumentPageStamp> = {}, size: [number, number] = A4) {
	const pdf = await PDFDocument.create({ updateMetadata: false })
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	for (const label of ["Body 1", "Body 2", "Certificate"]) {
		const page = pdf.addPage(size)
		page.drawText(label, { x: 72, y: size[1] / 2, size: 12, font, color: rgb(0, 0, 0) })
	}
	await stampNotarialDocumentPages(pdf, {
		layoutVersion: 11,
		notary: NOTARY,
		commissionUrl: COMMISSION_URL,
		totalPages: pdf.getPageCount(),
		certificatePages: 1,
		...extra,
	})
	return pdf
}

async function pageText(pdf: PDFDocument, index: number): Promise<string> {
	const doc = await PDFDocument.create({ updateMetadata: false })
	const [page] = await doc.copyPages(pdf, [index])
	doc.addPage(page!)
	return extractPdfText(Buffer.from(await doc.save()))
}

describe("JuanNotario footer note", () => {
	it("prints both lines on every page before the certificate, and not on the certificate", async () => {
		const pdf = await stamped({ footerNote: JUANNOTARIO_FOOTER_NOTE })
		for (const index of [0, 1]) {
			const text = await pageText(pdf, index)
			expect(text).toContain(JUANNOTARIO_FOOTER_NOTE[0])
			expect(text).toContain(JUANNOTARIO_FOOTER_NOTE[1])
		}
		const certificate = await pageText(pdf, 2)
		expect(certificate).not.toContain("JuanNotario")
		expect(certificate).not.toContain("QuanbyLegal")
	})

	it("leaves an untagged package byte-for-byte unchanged", async () => {
		const plain = Buffer.from(await (await stamped()).save())
		const empty = Buffer.from(await (await stamped({ footerNote: [] })).save())
		const blank = Buffer.from(await (await stamped({ footerNote: ["  "] })).save())
		expect(empty.equals(plain)).toBe(true)
		expect(blank.equals(plain)).toBe(true)
		expect(extractPdfText(plain)).not.toContain("JuanNotario")

		const tagged = Buffer.from(
			await (await stamped({ footerNote: JUANNOTARIO_FOOTER_NOTE })).save()
		)
		expect(tagged.equals(plain)).toBe(false)
	})

	it("matches the approved sample on A4: 6pt at x 36, centred on the seal card", async () => {
		const measure = await PDFDocument.create()
		const helvetica = await measure.embedFont(StandardFonts.Helvetica)
		const labelText = "Page 1 of 2"
		const labelWidth = helvetica.widthOfTextAtSize(labelText, REFERENCE_FRAME.labelSize)
		const label = {
			x: (A4[0] - labelWidth) / 2,
			y: REFERENCE_FRAME.labelBaseline,
			height: REFERENCE_FRAME.labelSize,
		}
		const card = referenceDocumentCard(A4[0], A4[1], label.x + labelWidth)
		expect(card).not.toBeNull()
		const layout = footerNoteLayout(
			JUANNOTARIO_FOOTER_NOTE,
			helvetica,
			{ visualWidth: A4[0], visualHeight: A4[1] },
			label,
			card
		)
		expect(layout).not.toBeNull()
		// This page is a hair larger than the frame's A4 base, so the frame scale is ~1.001.
		expect(layout!.x).toBeCloseTo(FOOTER_NOTE_FRAME.left, 1)
		expect(layout!.size).toBeCloseTo(FOOTER_NOTE_FRAME.size, 1)
		const [first, second] = layout!.baselines
		expect(first! - second!).toBeCloseTo(FOOTER_NOTE_FRAME.leading, 1)
		// The block's visual middle is the card's middle.
		const blockMiddle = (first! + second!) / 2 + layout!.size * FOOTER_NOTE_FRAME.middleFromBaseline
		expect(blockMiddle).toBeCloseTo(card!.y + card!.height / 2, 5)
		// And it ends well before 'Page 1 of 2'.
		const widest = Math.max(
			...JUANNOTARIO_FOOTER_NOTE.map(line => helvetica.widthOfTextAtSize(line, layout!.size))
		)
		expect(layout!.x + widest).toBeLessThan(label.x - FOOTER_NOTE_FRAME.labelGap)
	})

	it("shrinks on a narrow page so it never runs into the page label, and drops off a tiny one", async () => {
		const measure = await PDFDocument.create()
		const helvetica = await measure.embedFont(StandardFonts.Helvetica)
		const narrow = { visualWidth: 360, visualHeight: 600 }
		const label = { x: 160, y: 30, height: 5 }
		const layout = footerNoteLayout(JUANNOTARIO_FOOTER_NOTE, helvetica, narrow, label, null)
		expect(layout).not.toBeNull()
		const widest = Math.max(
			...JUANNOTARIO_FOOTER_NOTE.map(line => helvetica.widthOfTextAtSize(line, layout!.size))
		)
		expect(layout!.x + widest).toBeLessThanOrEqual(label.x - FOOTER_NOTE_FRAME.labelGap + 1e-6)

		const tiny = footerNoteLayout(
			JUANNOTARIO_FOOTER_NOTE,
			helvetica,
			{ visualWidth: 120, visualHeight: 160 },
			{ x: 40, y: 8, height: 2 },
			null
		)
		expect(tiny).toBeNull()
	})

	it("draws in the displayed page's space on a rotated page", async () => {
		const pdf = await PDFDocument.create({ updateMetadata: false })
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		for (let i = 0; i < 2; i++) {
			const page = pdf.addPage(A4)
			page.drawText(`Body ${i + 1}`, { x: 72, y: 400, size: 12, font })
		}
		pdf.getPage(0).setRotation(degrees(90))
		await stampNotarialDocumentPages(pdf, {
			layoutVersion: 11,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
			totalPages: 2,
			certificatePages: 1,
			footerNote: JUANNOTARIO_FOOTER_NOTE,
		})
		expect(await pageText(pdf, 0)).toContain(JUANNOTARIO_FOOTER_NOTE[0])
	})

	it("is not drawn on v10 packages, which leave uploaded pages untouched", async () => {
		const pdf = await PDFDocument.create({ updateMetadata: false })
		pdf.addPage(A4)
		pdf.addPage(A4)
		await stampNotarialDocumentPages(pdf, {
			layoutVersion: 10,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
			totalPages: 2,
			certificatePages: 1,
			footerNote: JUANNOTARIO_FOOTER_NOTE,
		})
		expect(extractPdfText(Buffer.from(await pdf.save()))).not.toContain("JuanNotario")
	})
})

describe("PRC Notaryo footer note", () => {
	it("prints both lines on every page before the certificate, and not on the certificate", async () => {
		const pdf = await stamped({ footerNote: PRC_FOOTER_NOTE })
		for (const index of [0, 1]) {
			const text = await pageText(pdf, index)
			expect(text).toContain(PRC_FOOTER_NOTE[0])
			expect(text).toContain(PRC_FOOTER_NOTE[1])
		}
		expect(await pageText(pdf, 2)).not.toContain("PRC Notaryo")
	})

	it("fits at the full 6pt on A4, like the JuanNotario note", async () => {
		const measure = await PDFDocument.create()
		const helvetica = await measure.embedFont(StandardFonts.Helvetica)
		const labelText = "Page 1 of 2"
		const labelWidth = helvetica.widthOfTextAtSize(labelText, REFERENCE_FRAME.labelSize)
		const label = {
			x: (A4[0] - labelWidth) / 2,
			y: REFERENCE_FRAME.labelBaseline,
			height: REFERENCE_FRAME.labelSize,
		}
		const card = referenceDocumentCard(A4[0], A4[1], label.x + labelWidth)
		const layout = footerNoteLayout(
			PRC_FOOTER_NOTE,
			helvetica,
			{ visualWidth: A4[0], visualHeight: A4[1] },
			label,
			card
		)
		expect(layout).not.toBeNull()
		expect(layout!.size).toBeCloseTo(FOOTER_NOTE_FRAME.size, 1)
	})
})

describe("DFA Notaryo footer note", () => {
	it("prints both lines on every page before the certificate, and not on the certificate", async () => {
		const pdf = await stamped({ footerNote: DFA_FOOTER_NOTE })
		for (const index of [0, 1]) {
			const text = await pageText(pdf, index)
			expect(text).toContain(DFA_FOOTER_NOTE[0])
			expect(text).toContain(DFA_FOOTER_NOTE[1])
		}
		expect(await pageText(pdf, 2)).not.toContain("DFA Notaryo")
	})

	it("fits at the full 6pt on A4, like the JuanNotario and PRC notes", async () => {
		const measure = await PDFDocument.create()
		const helvetica = await measure.embedFont(StandardFonts.Helvetica)
		const labelText = "Page 1 of 2"
		const labelWidth = helvetica.widthOfTextAtSize(labelText, REFERENCE_FRAME.labelSize)
		const label = {
			x: (A4[0] - labelWidth) / 2,
			y: REFERENCE_FRAME.labelBaseline,
			height: REFERENCE_FRAME.labelSize,
		}
		const card = referenceDocumentCard(A4[0], A4[1], label.x + labelWidth)
		const layout = footerNoteLayout(
			DFA_FOOTER_NOTE,
			helvetica,
			{ visualWidth: A4[0], visualHeight: A4[1] },
			label,
			card
		)
		expect(layout).not.toBeNull()
		expect(layout!.size).toBeCloseTo(FOOTER_NOTE_FRAME.size, 1)
	})
})

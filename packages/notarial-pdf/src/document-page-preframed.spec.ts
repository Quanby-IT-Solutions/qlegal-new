/**
 * RON-216: a Certified True Copy's content pages are the sealed original, which already carries
 * the header logos, page label and seal card. Stamping them again doubles all three, so those
 * pages are left as they are and only the certificate page is stamped.
 */

import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import {
	enpCommissionVerifyUrl,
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

async function stamped(extra: Partial<DocumentPageStamp> = {}) {
	const pdf = await PDFDocument.create({ updateMetadata: false })
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	for (const label of ["Body 1", "Body 2", "Certificate"]) {
		const page = pdf.addPage(A4)
		page.drawText(label, { x: 72, y: A4[1] / 2, size: 12, font, color: rgb(0, 0, 0) })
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

describe("stampNotarialDocumentPages preframedPages (RON-216)", () => {
	it("stamps every content page by default", async () => {
		const pdf = await stamped()
		expect(await pageText(pdf, 0)).toContain("Page 1 of 3")
		expect(await pageText(pdf, 1)).toContain("Page 2 of 3")
	})

	it("leaves preframed copy pages untouched and still stamps the certificate page", async () => {
		const pdf = await stamped({ preframedPages: 2 })
		for (const index of [0, 1]) {
			const text = await pageText(pdf, index)
			expect(text).toContain(`Body ${index + 1}`)
			expect(text).not.toMatch(/Page \d of 3/)
		}
		expect(await pageText(pdf, 2)).toContain("Page 3 of 3")
	})

	it("never skips the certificate page, even when asked for more pages than the copy has", async () => {
		const pdf = await stamped({ preframedPages: Number.MAX_SAFE_INTEGER })
		expect(await pageText(pdf, 0)).not.toMatch(/Page \d of 3/)
		expect(await pageText(pdf, 2)).toContain("Page 3 of 3")
	})
})

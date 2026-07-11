import { PDFDocument, StandardFonts } from "pdf-lib"

import { decryptPasswordProtectedPdf, pdfBufferLooksEncrypted } from "./decrypt-doconchain-pdf"

async function blankPdf(): Promise<Buffer> {
	const doc = await PDFDocument.create()
	const page = doc.addPage([612, 792])
	const font = await doc.embedFont(StandardFonts.Helvetica)
	page.drawText("Sample notarized body", { x: 72, y: 700, size: 12, font })
	return Buffer.from(await doc.save())
}

describe("decrypt-doconchain-pdf", () => {
	it("detects /Encrypt in PDF bytes", async () => {
		const plain = await blankPdf()
		expect(pdfBufferLooksEncrypted(plain)).toBe(false)
		expect(pdfBufferLooksEncrypted(Buffer.from("%PDF-1.7 /Encrypt"))).toBe(true)
	})

	it("returns the same bytes for an unencrypted PDF", async () => {
		const plain = await blankPdf()
		const out = await decryptPasswordProtectedPdf(plain, "any-password")
		expect(out.equals(plain)).toBe(true)
	})
})

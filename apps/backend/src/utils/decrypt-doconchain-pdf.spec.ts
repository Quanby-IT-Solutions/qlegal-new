import { PDFDocument, StandardFonts } from "pdf-lib"

import {
	decryptPasswordProtectedPdf,
	encryptPasswordProtectedPdf,
	pdfBufferLooksEncrypted,
} from "./decrypt-doconchain-pdf"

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

	// encryptPasswordProtectedPdf's real qpdf --encrypt call is only exercised where qpdf
	// is actually installed (Docker/staging) — same limitation as decryptPasswordProtectedPdf
	// above, whose real qpdf --decrypt path is likewise never hit by these bytes-in-memory
	// tests (blankPdf() is never encrypted, so both early-return before invoking qpdf).
	it("is a no-op on bytes that already look encrypted", async () => {
		const fakeEncrypted = Buffer.from("%PDF-1.7 /Encrypt fake-body")
		const out = await encryptPasswordProtectedPdf(fakeEncrypted, "any-password")
		expect(out.equals(fakeEncrypted)).toBe(true)
	})

	it("rejects an empty password before touching qpdf", async () => {
		const plain = await blankPdf()
		await expect(encryptPasswordProtectedPdf(plain, "   ")).rejects.toThrow(
			"Cannot encrypt PDF without a document password."
		)
	})
})

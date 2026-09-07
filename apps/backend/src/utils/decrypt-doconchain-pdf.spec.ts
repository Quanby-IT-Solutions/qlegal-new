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

	it("is a no-op on bytes that already look encrypted", async () => {
		const fakeEncrypted = Buffer.from("%PDF-1.7 /Encrypt fake-body")
		const out = await encryptPasswordProtectedPdf(fakeEncrypted, "any-password")
		expect(out.equals(fakeEncrypted)).toBe(true)
	})

	it("rejects an empty password before touching the encryptor", async () => {
		const plain = await blankPdf()
		await expect(encryptPasswordProtectedPdf(plain, "   ")).rejects.toThrow(
			"Cannot encrypt PDF without a document password."
		)
	})

	// muhammara ships a prebuilt native binary fetched at install time — unlike the qpdf
	// CLI this used to shell out to, no system package is required, so the real
	// encrypt/decrypt round trip can run here instead of only in Docker/staging.
	it("round-trips a real encrypt then decrypt with the same password", async () => {
		const plain = await blankPdf()
		const encrypted = await encryptPasswordProtectedPdf(plain, "s3cret-pass")
		expect(pdfBufferLooksEncrypted(encrypted)).toBe(true)

		const decrypted = await decryptPasswordProtectedPdf(encrypted, "s3cret-pass")
		expect(pdfBufferLooksEncrypted(decrypted)).toBe(false)

		const reopened = await PDFDocument.load(decrypted)
		expect(reopened.getPageCount()).toBe(1)
	})

	it("fails to decrypt a real encrypted PDF with the wrong password", async () => {
		const plain = await blankPdf()
		const encrypted = await encryptPasswordProtectedPdf(plain, "correct-pass")
		await expect(decryptPasswordProtectedPdf(encrypted, "wrong-pass")).rejects.toThrow()
	})
})

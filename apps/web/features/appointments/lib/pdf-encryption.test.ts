import { describe, expect, it } from "vitest"

import {
	PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE,
	assertPdfNotPasswordProtected,
	pdfBlobLooksEncrypted,
	pdfBytesLookEncrypted,
} from "./pdf-encryption"

describe("pdf-encryption", () => {
	it("detects /Encrypt in PDF bytes", () => {
		expect(pdfBytesLookEncrypted(new TextEncoder().encode("%PDF-1.7\nplain"))).toBe(false)
		expect(pdfBytesLookEncrypted(new TextEncoder().encode("%PDF-1.7\n/Encrypt\n"))).toBe(true)
	})

	it("detects encryption on blobs", async () => {
		await expect(
			pdfBlobLooksEncrypted(new Blob(["%PDF-1.7\nplain"], { type: "application/pdf" }))
		).resolves.toBe(false)
		await expect(
			pdfBlobLooksEncrypted(new Blob(["%PDF-1.7\n/Encrypt\n"], { type: "application/pdf" }))
		).resolves.toBe(true)
	})

	it("rejects password-protected PDFs with a clear unlock message", async () => {
		await expect(
			assertPdfNotPasswordProtected(new Blob(["%PDF-1.7\n/Encrypt\n"], { type: "application/pdf" }))
		).rejects.toThrow(PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE)
	})

	it("allows unlocked PDFs", async () => {
		await expect(
			assertPdfNotPasswordProtected(new Blob(["%PDF-1.7\nplain"], { type: "application/pdf" }))
		).resolves.toBeUndefined()
	})
})

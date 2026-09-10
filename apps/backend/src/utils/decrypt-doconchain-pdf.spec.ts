import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { randomUUID } from "node:crypto"

import { recrypt } from "muhammara"
import { PDFDocument, StandardFonts } from "pdf-lib"

import {
	decryptPasswordProtectedPdf,
	encryptPasswordProtectedPdf,
	isPdfOpenableWithPassword,
	pdfBufferLooksEncrypted,
} from "./decrypt-doconchain-pdf"

async function blankPdf(): Promise<Buffer> {
	const doc = await PDFDocument.create()
	const page = doc.addPage([612, 792])
	const font = await doc.embedFont(StandardFonts.Helvetica)
	page.drawText("Sample notarized body", { x: 72, y: 700, size: 12, font })
	return Buffer.from(await doc.save())
}

/**
 * Mimics Adobe Sign's own combinedDocument encryption exactly: a real /Encrypt
 * dictionary with an EMPTY user password (opens with no prompt) and a real, different
 * owner password — confirmed live against a real Adobe agreement. Distinct from
 * encryptPasswordProtectedPdf(), which always sets a real (non-empty) user password.
 */
async function withEmptyUserPasswordLock(pdf: Buffer, ownerPassword: string): Promise<Buffer> {
	const dir = await mkdtemp(join(tmpdir(), "qlegal-pdf-test-"))
	const inputPath = join(dir, `${randomUUID()}-input.pdf`)
	const outputPath = join(dir, `${randomUUID()}-output.pdf`)
	try {
		await writeFile(inputPath, pdf)
		recrypt(inputPath, outputPath, { userPassword: "", ownerPassword })
		return await readFile(outputPath)
	} finally {
		await rm(dir, { recursive: true, force: true }).catch(() => undefined)
	}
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

	// Adobe Sign's own combinedDocument PDF already carries a REAL /Encrypt
	// dictionary of its own (a post-signature empty-password edit-lock) — confirmed
	// live against a real agreement. Bailing out on "already looks encrypted" used to
	// silently skip our password entirely for every Adobe-signed document.
	it("re-encrypts with our password even when the input already carries someone else's encryption", async () => {
		const plain = await blankPdf()
		const vendorLocked = await withEmptyUserPasswordLock(plain, "adobe-owner-secret")
		expect(pdfBufferLooksEncrypted(vendorLocked)).toBe(true)

		const ours = await encryptPasswordProtectedPdf(vendorLocked, "our-real-password")

		expect(await isPdfOpenableWithPassword(ours, "our-real-password")).toBe(true)
		expect(await isPdfOpenableWithPassword(ours, "adobe-owner-secret")).toBe(false)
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

	describe("isPdfOpenableWithPassword", () => {
		it("is true only for the password that actually protects the file", async () => {
			const plain = await blankPdf()
			const encrypted = await encryptPasswordProtectedPdf(plain, "correct-pass")
			expect(await isPdfOpenableWithPassword(encrypted, "correct-pass")).toBe(true)
			expect(await isPdfOpenableWithPassword(encrypted, "wrong-pass")).toBe(false)
		})

		// muhammara ignores the password option entirely for a plain unencrypted file and
		// opens it fine regardless — isMissingExpectedPasswordProtection() must not rely on
		// this alone (it also checks pdfBufferLooksEncrypted first) or a stale never-protected
		// cached copy would look "fine" forever.
		it("is true for an unencrypted file even with an unrelated password (does not gate on this alone)", async () => {
			const plain = await blankPdf()
			expect(await isPdfOpenableWithPassword(plain, "any-password")).toBe(true)
		})
	})
})

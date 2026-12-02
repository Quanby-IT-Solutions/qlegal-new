import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { hasPdfSignature, PdfSanitizeError, sanitizePdfForSigning } from "./pdf-sanitize.js"

/** Shared with @repo/contracts (pdf-inspect) and the web / backend upload tests. */
const FIXTURES = join(
	dirname(fileURLToPath(import.meta.url)),
	"../../contracts/src/utils/__fixtures__/presigned-pdf"
)
const fixture = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, name)))
const LIMITS = { maxBytes: 50 * 1024 * 1024, maxPages: 500, maxMs: 30_000 }

describe("sanitizePdfForSigning: PDFs signed elsewhere", () => {
	it.each([
		"signed-approval.pdf",
		"signed-certified-nochange.pdf",
		"signed-noext",
		"docusign-like-xrefstream-signed.pdf",
	])("returns %s byte for byte (signature and certification kept)", async name => {
		const pdf = fixture(name)
		expect(hasPdfSignature(pdf)).toBe(true)
		const result = await sanitizePdfForSigning(pdf, LIMITS)
		expect(result.changed).toBe(false)
		expect(result.bytes).toBe(pdf)
	})

	it.each([
		"signed-then-encrypted.pdf",
		"enc-owner-aes256.pdf",
		"enc-owner-aes128.pdf",
		"enc-open-password-aes256.pdf",
		"xrefstream-enc-owner-aes256.pdf",
		"incremental-over-encrypted.pdf",
	])("refuses encrypted %s with PDF_ENCRYPTED (no auto-decrypt)", async name => {
		const error = await sanitizePdfForSigning(fixture(name), LIMITS).catch((e: unknown) => e)
		expect(error).toBeInstanceOf(PdfSanitizeError)
		expect((error as PdfSanitizeError).pdfCode).toBe("PDF_ENCRYPTED")
	})

	it("does not call a page that merely mentions /Encrypt encrypted", async () => {
		const result = await sanitizePdfForSigning(fixture("mentions-encrypt.pdf"), LIMITS)
		expect(result.changed).toBe(true)
	})
})

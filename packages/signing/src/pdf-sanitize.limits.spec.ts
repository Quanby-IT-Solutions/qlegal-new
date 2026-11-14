import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { PDFDocument } from "pdf-lib"
import { afterEach, describe, expect, it, vi } from "vitest"

import { PdfSanitizeError, sanitizePdfForSigning } from "./pdf-sanitize.js"

async function pdfWithPages(count: number): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	for (let i = 0; i < count; i++) pdf.addPage([595.28, 841.89])
	return pdf.save()
}

async function codeOf(run: () => Promise<unknown>): Promise<{ code: string; message: string }> {
	try {
		await run()
	} catch (error) {
		expect(error).toBeInstanceOf(PdfSanitizeError)
		const refusal = error as PdfSanitizeError
		return { code: refusal.pdfCode, message: refusal.message }
	}
	throw new Error("expected a refusal")
}

describe("sanitizePdfForSigning caps (QUA-631 AC1)", () => {
	it("changes nothing when no cap is given", async () => {
		const result = await sanitizePdfForSigning(await pdfWithPages(5))
		expect(result.changed).toBe(true)
	})

	it("refuses a file over the size cap, before parsing it", async () => {
		const bytes = await pdfWithPages(1)
		const refusal = await codeOf(() => sanitizePdfForSigning(bytes, { maxBytes: bytes.length - 1 }))
		expect(refusal.code).toBe("PDF_TOO_LARGE")
		expect(refusal.message).toMatch(/larger than the \d+ MB limit for signing/)
		await expect(sanitizePdfForSigning(bytes, { maxBytes: bytes.length })).resolves.toBeDefined()
	})

	it("refuses a file over the page cap, and accepts one at the cap", async () => {
		const bytes = await pdfWithPages(4)
		const refusal = await codeOf(() => sanitizePdfForSigning(bytes, { maxPages: 3 }))
		expect(refusal.code).toBe("PDF_TOO_MANY_PAGES")
		expect(refusal.message).toBe(
			"This file has more than 3 pages, which is the limit for signing. Split it into smaller files and re-upload."
		)
		await expect(sanitizePdfForSigning(bytes, { maxPages: 4 })).resolves.toBeDefined()
	})

	it("still reports an unreadable file as PDF_UNREADABLE, not a cap", async () => {
		const refusal = await codeOf(() =>
			sanitizePdfForSigning(Buffer.from("%PDF-1.4\nnot a pdf"), { maxBytes: 1000, maxPages: 5 })
		)
		expect(refusal.code).toBe("PDF_UNREADABLE")
	})
})

describe("the QUA-653 rebuild path keeps the caps (QUA-631)", () => {
	// A catalog replaced as generation 1 in an appended revision: it cannot be re-saved in place, so
	// sanitize copies its two pages into a new document.
	const REBUILD_FIXTURE = new Uint8Array(
		readFileSync(
			join(
				dirname(fileURLToPath(import.meta.url)),
				"__fixtures__",
				"pdf-structure",
				"incremental-root-generation-1-with-trans.pdf"
			)
		)
	)

	afterEach(() => vi.restoreAllMocks())

	it("takes the rebuild path with no caps set (the fixture really needs it)", async () => {
		const copyPages = vi.spyOn(PDFDocument.prototype, "copyPages")
		const result = await sanitizePdfForSigning(REBUILD_FIXTURE)
		expect(result.changed).toBe(true)
		expect(copyPages).toHaveBeenCalledTimes(1)
	})

	it("refuses a file over the page cap before any page is copied", async () => {
		const copyPages = vi.spyOn(PDFDocument.prototype, "copyPages")
		const refusal = await codeOf(() => sanitizePdfForSigning(REBUILD_FIXTURE, { maxPages: 1 }))
		expect(refusal.code).toBe("PDF_TOO_MANY_PAGES")
		expect(copyPages).not.toHaveBeenCalled()
		await expect(sanitizePdfForSigning(REBUILD_FIXTURE, { maxPages: 2 })).resolves.toBeDefined()
	})

	it("stops the rebuild once the time cap has passed", async () => {
		let now = 1_000_000
		vi.spyOn(Date, "now").mockImplementation(() => now)
		const realCopyPages = PDFDocument.prototype.copyPages
		// The copy itself is what runs long: the clock jumps past the cap while it runs.
		vi.spyOn(PDFDocument.prototype, "copyPages").mockImplementation(async function (
			this: PDFDocument,
			...args: Parameters<PDFDocument["copyPages"]>
		) {
			const pages = await realCopyPages.apply(this, args)
			now += 31_000
			return pages
		})
		const refusal = await codeOf(() => sanitizePdfForSigning(REBUILD_FIXTURE, { maxMs: 30_000 }))
		expect(refusal.code).toBe("PDF_TOO_SLOW")
		expect(refusal.message).toMatch(/took too long to prepare for signing/)
	})

	it("finishes the rebuild when it stays inside the time cap", async () => {
		const result = await sanitizePdfForSigning(REBUILD_FIXTURE, { maxMs: 30_000, maxPages: 500 })
		expect(result.changed).toBe(true)
	})

	it("reports an unreadable file as PDF_UNREADABLE with every cap set", async () => {
		const refusal = await codeOf(() =>
			sanitizePdfForSigning(Buffer.from("%PDF-1.4\nnot a pdf"), { maxMs: 30_000, maxPages: 500 })
		)
		expect(refusal.code).toBe("PDF_UNREADABLE")
	})
})

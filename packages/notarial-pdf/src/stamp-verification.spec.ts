/**
 * Stamping the verification footer, code and QR onto a signed PDF.
 *
 * Ported with its original cases. The load-bearing ones are structural rather
 * than cosmetic: the QR must stay off the content pages (it is drawn on an
 * opaque background, so overlaying it would white out body text), every page
 * must carry a number (the only defence a printed stack has against a page
 * being removed), and stamping must change the bytes — which is precisely why
 * sealing has to happen after it, not before.
 */

import { createHash } from "node:crypto"
import {
	decodePDFRawStream,
	PDFArray,
	PDFDict,
	PDFDocument,
	PDFName,
	PDFNumber,
	PDFRawStream,
	PDFString,
	rgb,
	StandardFonts,
} from "pdf-lib"

import { stampVerification } from "./stamp-verification.js"
import { extractPdfText } from "./testing/pdf-text.js"

/** Same digest the audit helper reports. Kept local so this package does not import the backend. */
function sha256Hex(bytes: Buffer | Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex")
}

/** A minimal multi-page PDF, standing in for a merged signed document. */
async function samplePdf(pages = 2): Promise<Buffer> {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)

	for (let i = 0; i < pages; i++) {
		const page = pdf.addPage([595.28, 841.89])
		page.drawText(`Body content, page ${i + 1}`, {
			x: 50,
			y: 700,
			size: 12,
			font,
			color: rgb(0, 0, 0),
		})
	}

	return Buffer.from(await pdf.save())
}

const OPTIONS = { code: "7F3KM9D2BX", verifyUrl: "https://qsign.example.com/verify" }

/** The stamped bytes alone, for the assertions that do not care about the count. */
async function stampBytes(pdf: Buffer, options = OPTIONS): Promise<Buffer> {
	return (await stampVerification(pdf, options)).bytes
}

describe("stampVerification", () => {
	it("appends one verification sheet and reports the new total", async () => {
		const original = await samplePdf(3)
		const stamped = await stampVerification(original, OPTIONS)

		expect(stamped.bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-")
		expect((await PDFDocument.load(stamped.bytes)).getPageCount()).toBe(4)
		// The reported count includes the appended sheet, because that is what
		// someone counting a printed stack is holding.
		expect(stamped.pageCount).toBe(4)
	})

	it("renders the verification sheet with the code and the page total", async () => {
		const text = extractPdfText(await stampBytes(await samplePdf(3)))

		expect(text).toContain("Document verification")
		expect(text).toContain("QS-7F3KM-9D2BX")
		expect(text).toContain("This document has 4 pages, numbered in the footer of each.")
		// The honest limitation belongs on the sheet, not only in the app.
		expect(text).toContain("Paper cannot be checked this way")
	})

	it("keeps the QR off the content pages, where it would white out body text", async () => {
		// The QR is drawn on an opaque background, so overlaying it on a content
		// page would erase whatever sat underneath. It belongs only on the sheet.
		const pdf = await PDFDocument.load(await stampBytes(await samplePdf(2)))

		expect(pdf.getPageCount()).toBe(3)
		// A QR is one filled path holding a subpath per merged run of dark modules
		// (236 of them at this URL). A stamped content page should carry only the
		// footer's two backing strips.
		expect(filledPathCount(pdf, 0)).toBe(2)
		expect(filledPathCount(pdf, 1)).toBe(2)
		expect(filledPathCount(pdf, 2)).toBeGreaterThan(100)
	})

	it("stamps the footer onto every page, so an excerpt still carries it", async () => {
		const stamped = await stampBytes(await samplePdf(3))
		const text = extractPdfText(stamped)

		// Three content pages plus the appended sheet, and the sheet also prints
		// the code in its body.
		const occurrences = text.split("QS-7F3KM-9D2BX").length - 1
		expect(occurrences).toBe(5)
	})

	it("prints the host and the code, without the scheme", async () => {
		const text = extractPdfText(await stampBytes(await samplePdf(1)))

		expect(text).toContain("qsign.example.com/verify")
		expect(text).toContain("QS-7F3KM-9D2BX")
		expect(text).not.toContain("https://qsign.example.com")
	})

	it("preserves the original page content", async () => {
		const text = extractPdfText(await stampBytes(await samplePdf(2)))

		expect(text).toContain("Body content, page 1")
		expect(text).toContain("Body content, page 2")
	})

	it("embeds the deep link as a clickable annotation", async () => {
		const stamped = await stampBytes(await samplePdf(1))

		expect(await linkUris(stamped)).toEqual(["https://qsign.example.com/verify/QS-7F3KM-9D2BX"])
	})

	it("keeps annotations that the document already had", async () => {
		const pdf = await PDFDocument.create()
		const page = pdf.addPage()
		const existing = pdf.context.register(
			pdf.context.obj({ Type: "Annot", Subtype: "Link", Rect: [0, 0, 10, 10] })
		)
		page.node.set(PDFName.of("Annots"), pdf.context.obj([existing]))

		const stamped = await stampBytes(Buffer.from(await pdf.save()))
		const reloaded = await PDFDocument.load(stamped)
		const annots = reloaded.getPage(0).node.Annots()

		// The pre-existing annotation plus the footer link.
		expect(annots?.size()).toBe(2)
	})

	it("marks every link printable, so the PDF/A conversion keeps it clickable", async () => {
		// Ghostscript's PDF/A pass drops any annotation without the Print flag
		// (/F 4), which is how the sealed copy lost its clickable QR.
		const pdf = await PDFDocument.load(await stampBytes(await samplePdf(1)))
		const flags: number[] = []
		for (const page of pdf.getPages()) {
			const annots = page.node.Annots()
			for (let i = 0; i < (annots?.size() ?? 0); i++) {
				const flag = annots!.lookup(i, PDFDict).lookup(PDFName.of("F"), PDFNumber)
				flags.push(flag?.asNumber() ?? 0)
			}
		}

		// The footer link on each sheet plus the summary QR on the appended sheet.
		expect(flags.length).toBe(3)
		expect(flags.every(flag => (flag & 4) === 4)).toBe(true)
	})

	it("numbers every page, so a printed stack reveals a removed page", async () => {
		const text = extractPdfText(await stampBytes(await samplePdf(4)))

		// Five, not four: the appended sheet is numbered too, so removing it
		// would leave a gap rather than pass unnoticed.
		for (const label of [
			"Page 1 of 5",
			"Page 2 of 5",
			"Page 3 of 5",
			"Page 4 of 5",
			"Page 5 of 5",
		]) {
			expect(text).toContain(label)
		}
	})

	it("numbers a one-page document across its two resulting sheets", async () => {
		const text = extractPdfText(await stampBytes(await samplePdf(1)))

		expect(text).toContain("Page 1 of 2")
		expect(text).toContain("Page 2 of 2")
	})

	it("keeps the footer link clear of the page label", async () => {
		// The link rectangle must not reach under the right-aligned label, or
		// clicking the page number would navigate instead of selecting text.
		const stamped = await stampBytes(await samplePdf(1))
		const pdf = await PDFDocument.load(stamped)
		const annots = pdf.getPage(0).node.Annots()
		const rect = annots!.lookup(0, PDFDict).lookup(PDFName.of("Rect"), PDFArray)

		const right = Number(rect.get(2)!.toString())
		const { width } = pdf.getPage(0).getSize()

		// 28pt margin + the label's own width, so the link stops well short.
		expect(right).toBeLessThan(width - 28)
	})

	it("changes the bytes, which is why sealing has to happen afterwards", async () => {
		const original = await samplePdf(1)
		const stamped = await stampBytes(original)

		expect(sha256Hex(stamped)).not.toBe(sha256Hex(original))
	})

	it("is deterministic for the same input and code", async () => {
		const original = await samplePdf(1)

		const first = await stampBytes(original)
		const second = await stampBytes(original)

		// Not a correctness requirement in itself, but a changing stamp would
		// mean a re-run produced a different seal for the same document.
		expect(extractPdfText(first)).toBe(extractPdfText(second))
	})

	it("tolerates a verify URL with a trailing slash", async () => {
		const stamped = await stampBytes(await samplePdf(1), {
			...OPTIONS,
			verifyUrl: "https://qsign.example.com/verify/",
		})

		// No doubled slash in the deep link.
		expect(await linkUris(stamped)).toEqual(["https://qsign.example.com/verify/QS-7F3KM-9D2BX"])
	})

	it("keeps the original page count when the QR sheet is disabled", async () => {
		const original = await samplePdf(2)
		const stamped = await stampVerification(original, {
			...OPTIONS,
			appendQrSheet: false,
			footerAlign: "left",
		})

		const pdf = await PDFDocument.load(stamped.bytes)
		expect(pdf.getPageCount()).toBe(2)
		expect(stamped.pageCount).toBe(2)
		const text = extractPdfText(stamped.bytes)
		expect(text).toContain("Code QS-7F3KM-9D2BX")
		expect(text).not.toContain("Page 1 of 3")
		expect(await linkUris(stamped.bytes)).toEqual([
			"https://qsign.example.com/verify/QS-7F3KM-9D2BX",
		])
	})

	it("rejects bytes that are not a PDF, so the caller can fall back", async () => {
		await expect(stampVerification(Buffer.from("not a pdf"), OPTIONS)).rejects.toThrow()
	})
})

/**
 * The URIs of every link annotation on page 1.
 *
 * Read through pdf-lib rather than grepped out of the bytes: annotation
 * dictionaries end up inside a compressed object stream, so a raw byte search
 * finds nothing even when the link is there.
 */
async function linkUris(pdfBytes: Buffer): Promise<string[]> {
	const pdf = await PDFDocument.load(pdfBytes)
	const annots = pdf.getPage(0).node.Annots()
	const uris: string[] = []

	for (let i = 0; i < (annots?.size() ?? 0); i++) {
		const action = annots!.lookup(i, PDFDict).lookup(PDFName.of("A"), PDFDict)
		const uri = action?.lookup(PDFName.of("URI"), PDFString)
		if (uri) {
			uris.push(uri.decodeText())
		}
	}

	return uris
}

/**
 * Counts filled closed paths in one page's content streams.
 *
 * Counts `h` (closePath), not `re`: pdf-lib emits rectangles as explicit
 * move/line/close paths rather than using the rectangle operator, so searching
 * for `re` finds nothing and the assertion passes for the wrong reason — which
 * it did on the first attempt at this test.
 *
 * Reads the decoded stream rather than the raw file bytes, because page
 * content is Flate-compressed.
 */
function filledPathCount(pdf: PDFDocument, pageIndex: number): number {
	const contents = pdf.getPage(pageIndex).node.Contents()
	if (!contents) {
		return 0
	}

	const refs = contents instanceof PDFArray ? contents.asArray() : [contents]
	let total = 0

	for (const ref of refs) {
		const stream = pdf.context.lookup(ref)
		if (!(stream instanceof PDFRawStream)) {
			continue
		}

		const decoded = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1")
		total += (decoded.match(/\sh\s/g) ?? []).length
	}

	return total
}

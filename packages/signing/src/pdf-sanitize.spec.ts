import { readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { decodePDFRawStream, PDFDocument, PDFName, StandardFonts, type PDFRawStream } from "pdf-lib"
import { describe, expect, it } from "vitest"

import {
	describePdfSanitizeFailure,
	hasPdfSignature,
	PDF_ENCRYPTED_MESSAGE,
	PDF_UNREADABLE_MESSAGE,
	PdfSanitizeError,
	sanitizePdfForSigning,
} from "./pdf-sanitize.js"
import { resolvePlaceholder } from "./plain-placeholder.js"

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "__fixtures__", "pdf-structure")
const fixture = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, `${name}.pdf`)))

/** Fixtures the placeholder's parser can take once they are sanitized. */
const WORKABLE = [
	"pages-xref-points-at-info",
	"pages-xref-points-at-info-byterange-text",
	"pdflib-default-xref-stream",
	"direct-info-escaped-parens",
	"indirect-info-escaped-parens",
	"classic-direct-info",
	"slash-in-creator-before-root",
	"content-contains-word-trailer",
	"moa-like-2page-with-footer",
]

function placeholderCanExtend(pdf: Uint8Array): boolean {
	try {
		resolvePlaceholder()({
			pdfBuffer: Buffer.from(pdf),
			reason: "r",
			contactInfo: "",
			name: "n",
			location: "",
			signatureLength: 64,
		})
		return true
	} catch {
		return false
	}
}

async function pageContent(pdf: Uint8Array, index: number): Promise<string> {
	const doc = await PDFDocument.load(pdf, { updateMetadata: false })
	const contents = doc.getPage(index).node.Contents()
	const stream = doc.context.lookup(contents) as PDFRawStream
	return Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1")
}

describe("sanitizePdfForSigning (QUA-629)", () => {
	it("has every fixture on disk", () => {
		const onDisk = new Set(readdirSync(FIXTURES).map(name => name.replace(/\.pdf$/, "")))
		for (const name of WORKABLE) expect(onDisk.has(name), name).toBe(true)
	})

	it("reproduces the exact failure on the raw fixture", () => {
		expect(() =>
			resolvePlaceholder()({
				pdfBuffer: Buffer.from(fixture("pages-xref-points-at-info-byterange-text")),
				reason: "r",
				contactInfo: "",
				name: "n",
				location: "",
				signatureLength: 64,
			})
		).toThrow(/Failed to locate object/)
	})

	for (const name of WORKABLE) {
		it(`${name}: the placeholder can extend the sanitized file`, async () => {
			const { bytes, changed } = await sanitizePdfForSigning(fixture(name))
			expect(changed).toBe(true)
			expect(placeholderCanExtend(bytes)).toBe(true)
		})
	}

	it("keeps the visual content: page count, sizes and content streams are unchanged", async () => {
		for (const name of ["pages-xref-points-at-info", "moa-like-2page-with-footer"]) {
			const before = fixture(name)
			const { bytes } = await sanitizePdfForSigning(before)
			const original = await PDFDocument.load(before, { updateMetadata: false })
			const clean = await PDFDocument.load(bytes, { updateMetadata: false })
			expect(clean.getPageCount()).toBe(original.getPageCount())
			for (let i = 0; i < original.getPageCount(); i++) {
				expect(clean.getPage(i).getSize()).toEqual(original.getPage(i).getSize())
				expect(await pageContent(bytes, i)).toBe(await pageContent(before, i))
			}
		}
	})

	it("keeps the metadata as it was: no new producer or modification date", async () => {
		const { bytes } = await sanitizePdfForSigning(fixture("direct-info-escaped-parens"))
		const clean = await PDFDocument.load(bytes, { updateMetadata: false })
		expect(clean.getAuthor()).toBe("(anonymous)")
		expect(clean.getProducer()).toBeUndefined()
		expect(clean.getModificationDate()).toBeUndefined()
	})

	it("registers a direct trailer /Info as an indirect object", async () => {
		const { bytes } = await sanitizePdfForSigning(fixture("classic-direct-info"))
		const text = Buffer.from(bytes).toString("latin1")
		const trailer = text.slice(text.lastIndexOf("trailer"))
		expect(trailer).toMatch(/\/Info\s+\d+\s+0\s+R/)
		expect(trailer).not.toMatch(/\/Info\s*<</)
	})

	it("writes a classic cross-reference table, not a stream", async () => {
		const { bytes } = await sanitizePdfForSigning(fixture("pdflib-default-xref-stream"))
		const text = Buffer.from(bytes).toString("latin1")
		expect(text).toContain("\ntrailer")
		expect(text).not.toContain("/Type /XRef")
	})

	it("is deterministic: sanitizing the output again gives the same bytes", async () => {
		for (const name of WORKABLE) {
			const first = await sanitizePdfForSigning(fixture(name))
			const second = await sanitizePdfForSigning(first.bytes)
			expect(Buffer.from(second.bytes).equals(Buffer.from(first.bytes)), name).toBe(true)
			const again = await sanitizePdfForSigning(fixture(name))
			expect(Buffer.from(again.bytes).equals(Buffer.from(first.bytes)), name).toBe(true)
		}
	})

	it("only skips a file that really carries a signature", async () => {
		// A bare mention of /ByteRange in the metadata is not a signature.
		const mention = fixture("pages-xref-points-at-info-byterange-text")
		expect(hasPdfSignature(mention)).toBe(false)
		expect((await sanitizePdfForSigning(mention)).changed).toBe(true)

		const signed = new Uint8Array(
			Buffer.from("%PDF-1.4\n1 0 obj\n<< /ByteRange [0 100 200 300] /Contents <00> >>\nendobj\n")
		)
		expect(hasPdfSignature(signed)).toBe(true)
		const result = await sanitizePdfForSigning(signed)
		expect(result.changed).toBe(false)
		expect(result.bytes).toBe(signed)
	})

	describe("files that cannot be processed", () => {
		async function encrypted(): Promise<Uint8Array> {
			const doc = await PDFDocument.create()
			doc.addPage([200, 200]).drawText("x", { font: await doc.embedFont(StandardFonts.Helvetica) })
			const dict = doc.context.obj({
				Filter: PDFName.of("Standard"),
				V: 1,
				R: 2,
				P: -4,
			})
			doc.context.trailerInfo.Encrypt = doc.context.register(dict)
			return doc.save({ useObjectStreams: false })
		}

		async function failure(pdf: Uint8Array): Promise<PdfSanitizeError> {
			const error = await sanitizePdfForSigning(pdf).then(
				() => null,
				(caught: unknown) => caught
			)
			expect(error).toBeInstanceOf(PdfSanitizeError)
			return error as PdfSanitizeError
		}

		it("an encrypted PDF is refused with PDF_ENCRYPTED and a user message", async () => {
			const error = await failure(await encrypted())
			expect(error.pdfCode).toBe("PDF_ENCRYPTED")
			expect(error.code).toBe("MALFORMED")
			expect(error.message).toBe(PDF_ENCRYPTED_MESSAGE)
		})

		it("a corrupt PDF is refused with PDF_UNREADABLE and no parser wording", async () => {
			for (const corrupt of [
				fixture("garbage-trailer-after-eof"),
				fixture("root-value-is-info-keys"),
				new Uint8Array(Buffer.from("%PDF-1.4\nthis is not a pdf at all")),
				new Uint8Array(Buffer.from("not a pdf")),
			]) {
				const error = await failure(corrupt)
				expect(error.pdfCode).toBe("PDF_UNREADABLE")
				expect(error.message).toBe(PDF_UNREADABLE_MESSAGE)
				expect(error.message).not.toMatch(/Failed to (parse|locate)|offset|Expected/i)
			}
		})

		it("keeps the parser detail on cause, and the log line has no document text", async () => {
			const error = await failure(fixture("garbage-trailer-after-eof"))
			expect(error.cause).toBeInstanceOf(Error)
			const line = describePdfSanitizeFailure(error)
			expect(line).toMatch(/^PDF_UNREADABLE/)
			expect(line).not.toContain("anonymous")
			expect(line).not.toContain("ChatGPT")
		})
	})
})

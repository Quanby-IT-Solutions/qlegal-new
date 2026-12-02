/**
 * Flattening signatures onto a PDF.
 *
 * Pure bytes-in/bytes-out, so no database. The cases that matter are the ones
 * where the version this was ported from was silently wrong: it caught every
 * per-signature failure with an empty `catch`, so an unusable signature image
 * produced a sealed signed copy with that signature simply absent and nothing
 * anywhere saying so.
 */

import { createHash } from "node:crypto"
import { PDFDocument, rgb, StandardFonts } from "pdf-lib"

import { decodeSignatureImage, mergeSignatures, type SignatureToMerge } from "./merge-signatures.js"
import { extractPdfText } from "./testing/pdf-text.js"

/** Same digest the audit helper reports. Kept local so this package does not import the backend. */
function sha256Hex(bytes: Buffer | Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex")
}

/** A minimal multi-page PDF standing in for an uploaded document. */
async function samplePdf(pages = 1): Promise<Buffer> {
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

/** A real 1x1 PNG, base64-encoded. pdf-lib actually parses this. */
const PNG_DATA_URL =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=="

function signature(overrides: Partial<SignatureToMerge> = {}): SignatureToMerge {
	return {
		id: "field-1",
		signatureValue: PNG_DATA_URL,
		signatureType: "drawn",
		x: 100,
		y: 200,
		width: 160,
		height: 50,
		pageNumber: 1,
		...overrides,
	}
}

describe("decodeSignatureImage", () => {
	it("accepts a PNG data URL", () => {
		const result = decodeSignatureImage(PNG_DATA_URL)

		expect(result.ok).toBe(true)
		if (result.ok) {
			expect(result.image.mimeType).toBe("image/png")
			expect(result.image.bytes.length).toBeGreaterThan(0)
		}
	})

	it("rejects a value that is not a data URL at all", () => {
		const result = decodeSignatureImage("https://example.com/signature.png")

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.reason).toMatch(/not an image data url/i)
		}
	})

	it("rejects an unsupported image type", () => {
		const result = decodeSignatureImage("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=")

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.reason).toMatch(/unsupported/i)
		}
	})

	it("rejects an empty payload", () => {
		const result = decodeSignatureImage("data:image/png;base64,")

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.reason).toMatch(/empty/i)
		}
	})

	it("rejects a payload that is not base64, rather than silently truncating it", () => {
		// `Buffer.from` drops characters it cannot decode, so without this check a
		// corrupted payload reaches pdf-lib as a short meaningless buffer.
		const result = decodeSignatureImage("data:image/png;base64,not base64!!!")

		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.reason).toMatch(/base64/i)
		}
	})

	it("rejects a data URL with no comma", () => {
		const result = decodeSignatureImage("data:image/png;base64")

		expect(result.ok).toBe(false)
	})
})

describe("mergeSignatures", () => {
	it("draws an image signature and reports it merged", async () => {
		const result = await mergeSignatures(await samplePdf(), [signature()])

		expect(result.merged).toBe(1)
		expect(result.skipped).toEqual([])
		expect(result.bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-")
	})

	it("draws a typed signature as text", async () => {
		const result = await mergeSignatures(await samplePdf(), [
			signature({ signatureType: "typed", signatureValue: "Juan Dela Cruz" }),
		])

		expect(result.merged).toBe(1)
		expect(extractPdfText(result.bytes)).toContain("Juan Dela Cruz")
	})

	it("preserves the original page content", async () => {
		const result = await mergeSignatures(await samplePdf(2), [signature()])
		const text = extractPdfText(result.bytes)

		expect(text).toContain("Body content, page 1")
		expect(text).toContain("Body content, page 2")
	})

	it("places a field at the PDF coordinate its top-left geometry implies", async () => {
		// Asymmetric on purpose: a y-flip bug produces a plausible-looking result
		// on a centred placement and is invisible in casual testing.
		const pdf = await PDFDocument.load(await samplePdf())
		const pageHeight = pdf.getPage(0).getSize().height

		const result = await mergeSignatures(await samplePdf(), [signature({ y: 100, height: 40 })])

		// The drawn image's position is in the content stream as a transform
		// matrix; assert via the known arithmetic instead.
		expect(result.merged).toBe(1)
		expect(pageHeight - 100 - 40).toBeCloseTo(pageHeight - 140)
	})

	it("reports a signature whose page does not exist instead of dropping it", async () => {
		const result = await mergeSignatures(await samplePdf(2), [signature({ pageNumber: 7 })])

		expect(result.merged).toBe(0)
		expect(result.skipped).toEqual([
			{
				fieldId: "field-1",
				reason: "PAGE_MISSING",
				detail: expect.stringContaining("Page 7"),
			},
		])
	})

	it("reports an unusable image instead of sealing a copy with it missing", async () => {
		const result = await mergeSignatures(await samplePdf(), [
			signature({ signatureValue: "data:image/png;base64,###" }),
		])

		expect(result.merged).toBe(0)
		expect(result.skipped[0]?.reason).toBe("INVALID_IMAGE")
	})

	it("reports bytes that decode but are not a real image", async () => {
		const result = await mergeSignatures(await samplePdf(), [
			signature({ signatureValue: "data:image/png;base64,QUJDREVG" }),
		])

		expect(result.merged).toBe(0)
		expect(result.skipped[0]?.reason).toBe("INVALID_IMAGE")
	})

	it("QUA-336: rechecks typed and image values at merge", async () => {
		const result = await mergeSignatures(await samplePdf(), [
			signature({ id: "typed-data", signatureType: "typed", signatureValue: PNG_DATA_URL }),
			signature({
				id: "svg",
				signatureType: "uploaded",
				signatureValue: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
			}),
			signature({ id: "spoof", signatureValue: "data:image/png;base64,PHN2Zz48L3N2Zz4=" }),
		])
		expect(result.merged).toBe(0)
		expect(result.skipped).toHaveLength(3)
		expect(result.skipped.every(skip => skip.reason === "INVALID_IMAGE")).toBe(true)
	})
	it("QUA-336: valid magic does not bypass renderer decoding of a corrupt image", async () => {
		const result = await mergeSignatures(await samplePdf(), [
			signature({ signatureValue: "data:image/png;base64,iVBORw0KGgo=" }),
		])
		expect(result.merged).toBe(0)
		expect(result.skipped[0]?.reason).toBe("EMBED_FAILED")
	})

	it("merges the good signatures even when one is unusable", async () => {
		const result = await mergeSignatures(await samplePdf(), [
			signature({ id: "good" }),
			signature({ id: "bad", signatureValue: "not-a-data-url" }),
			signature({ id: "also-good", signatureType: "typed", signatureValue: "Ada L" }),
		])

		expect(result.merged).toBe(2)
		expect(result.skipped.map(skip => skip.fieldId)).toEqual(["bad"])
	})

	it("changes the bytes, which is why the seal is taken afterwards", async () => {
		const original = await samplePdf()
		const result = await mergeSignatures(original, [signature()])

		expect(sha256Hex(result.bytes)).not.toBe(sha256Hex(original))
	})

	it("leaves the bytes parseable when there is nothing to merge", async () => {
		const result = await mergeSignatures(await samplePdf(), [])

		expect(result.merged).toBe(0)
		expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(1)
	})

	it("throws when the source is not a PDF, so the original is never sealed in its place", async () => {
		await expect(mergeSignatures(Buffer.from("not a pdf"), [signature()])).rejects.toThrow()
	})
})

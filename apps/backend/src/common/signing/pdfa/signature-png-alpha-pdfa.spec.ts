/**
 * A transparent signature PNG must keep its alpha through the two steps that
 * actually stamp ink onto a QSign package: `mergeSignatures` (pdf-lib
 * `embedPng`, which writes a `/SMask`) and, when Ghostscript is installed,
 * `convertPdfToPdfA`.
 *
 * PDF/A-2b allows transparency. The conversion flags
 * (`-dPDFA=2`, `-dPDFACompatibilityPolicy=1`, `-sColorConversionStrategy=RGB`)
 * do not name transparency and do not flatten images on purpose, but policy 1
 * may drop features Ghostscript thinks are incompatible. This fixture is the
 * regression check that an SMask survives both steps.
 *
 * The Ghostscript half is skipped when `resolveGhostscriptBinary()` returns
 * null, the same optional-binary pattern as
 * `const suite = cond ? describe : describe.skip` used in integration specs.
 */

import { deflateSync } from "node:zlib"

import { PDFDocument, StandardFonts, rgb } from "pdf-lib"

import { mergeSignatures } from "@repo/notarial-pdf"

import { convertPdfToPdfA, resolveGhostscriptBinary } from "./convert-to-pdfa"

/** A real RGBA PNG: opaque blue ink in the middle, fully transparent paper. */
function transparentSignaturePng(width = 24, height = 16): Uint8Array {
	const raw = Buffer.alloc(height * (1 + width * 4))
	const inkLeft = Math.floor(width / 4)
	const inkRight = Math.ceil((width * 3) / 4)
	const inkTop = Math.floor(height / 4)
	const inkBottom = Math.ceil((height * 3) / 4)
	for (let y = 0; y < height; y++) {
		raw[y * (1 + width * 4)] = 0
		for (let x = 0; x < width; x++) {
			const o = y * (1 + width * 4) + 1 + x * 4
			const ink = x >= inkLeft && x < inkRight && y >= inkTop && y < inkBottom
			raw[o] = ink ? 20 : 0
			raw[o + 1] = ink ? 40 : 0
			raw[o + 2] = ink ? 180 : 0
			raw[o + 3] = ink ? 255 : 0
		}
	}
	const ihdr = Buffer.alloc(13)
	ihdr.writeUInt32BE(width, 0)
	ihdr.writeUInt32BE(height, 4)
	ihdr[8] = 8
	ihdr[9] = 6
	const crc = (body: Buffer) => {
		let c = ~0
		for (let i = 0; i < body.length; i++) {
			c ^= body[i]!
			for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
		}
		return ~c >>> 0
	}
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data])
		const out = Buffer.alloc(12 + data.length)
		out.writeUInt32BE(data.length, 0)
		body.copy(out, 4)
		out.writeUInt32BE(crc(body), 8 + data.length)
		return out
	}
	return new Uint8Array(
		Buffer.concat([
			Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			chunk("IHDR", ihdr),
			chunk("IDAT", deflateSync(raw)),
			chunk("IEND", Buffer.alloc(0)),
		])
	)
}

function pngDataUrl(bytes: Uint8Array): string {
	return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`
}

function pdfHasSMask(bytes: Uint8Array): boolean {
	return Buffer.from(bytes).toString("latin1").includes("/SMask")
}

async function samplePdf(): Promise<Buffer> {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const page = pdf.addPage([595.28, 841.89])
	page.drawText("Body content, page 1", {
		x: 50,
		y: 700,
		size: 12,
		font,
		color: rgb(0, 0, 0),
	})
	return Buffer.from(await pdf.save())
}

async function mergeTransparentSignature() {
	return mergeSignatures(await samplePdf(), [
		{
			id: "field-1",
			signatureValue: pngDataUrl(transparentSignaturePng()),
			signatureType: "drawn",
			x: 80,
			y: 200,
			width: 160,
			height: 50,
			pageNumber: 1,
		},
	])
}

describe("transparent signature PNG through merge and PDF/A-2b", () => {
	it("keeps an SMask after mergeSignatures", async () => {
		const result = await mergeTransparentSignature()
		expect(result.merged).toBe(1)
		expect(result.skipped).toEqual([])
		expect(pdfHasSMask(result.bytes)).toBe(true)
	})

	it("keeps the SMask after Ghostscript PDF/A-2b conversion when gs is available", async () => {
		const gs = await resolveGhostscriptBinary()
		if (!gs) return

		const merged = await mergeTransparentSignature()
		expect(pdfHasSMask(merged.bytes)).toBe(true)

		const converted = await convertPdfToPdfA(merged.bytes)
		expect(converted.ok).toBe(true)
		if (converted.ok) {
			expect(pdfHasSMask(converted.bytes)).toBe(true)
		}
	})
})

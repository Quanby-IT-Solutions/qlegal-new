/**
 * Vertical signature images are turned 90° counter-clockwise inside horizontal plotted
 * signature fields when the sealed PDF is merged, using the same shared rule as the preview.
 */
import { decodePDFRawStream, PDFArray, PDFDocument, type PDFRawStream } from "pdf-lib"
import { describe, expect, it } from "vitest"

import {
	effectiveSignatureRotation,
	signatureAutoRotation,
	signatureInkBox,
} from "@repo/qsign-contracts/signature-orientation"

import { mergeSignatures, type SignatureToMerge } from "./merge-signatures.js"
import { solidPngDataUrl } from "./testing/solid-png.js"

async function pageContent(bytes: Uint8Array): Promise<string> {
	const pdf = await PDFDocument.load(bytes)
	const contents = pdf.getPage(0).node.Contents()
	const streams =
		contents instanceof PDFArray
			? contents.asArray().map(ref => pdf.context.lookup(ref))
			: [contents]
	return streams
		.map(stream =>
			Buffer.from(decodePDFRawStream(stream as PDFRawStream).decode()).toString("latin1")
		)
		.join("\n")
}

async function mergedContent(sig: Partial<SignatureToMerge>): Promise<string> {
	const pdf = await PDFDocument.create()
	pdf.addPage([595.28, 841.89])
	const result = await mergeSignatures(Buffer.from(await pdf.save()), [
		{
			id: "f1",
			signatureValue: solidPngDataUrl(40, 120),
			signatureType: "drawn",
			x: 72,
			y: 120,
			width: 200,
			height: 60,
			pageNumber: 1,
			fieldType: "signature",
			...sig,
		},
	])
	expect(result.merged).toBe(1)
	return pageContent(result.bytes)
}

const portrait = solidPngDataUrl(40, 120)
const landscape = solidPngDataUrl(120, 40)

describe("mergeSignatures auto-rotation of vertical signatures", () => {
	it("draws a portrait signature exactly as a field rotated 270° (90° counter-clockwise)", async () => {
		const auto = await mergedContent({ signatureValue: portrait })
		const manual = await mergedContent({ signatureValue: portrait, rotation: 270 })
		expect(auto).toBe(manual)
		const upright = await mergedContent({ signatureValue: landscape })
		expect(auto).not.toBe(upright)
	})

	it("leaves a landscape signature upright", async () => {
		const drawn = await mergedContent({ signatureValue: landscape })
		const explicit = await mergedContent({ signatureValue: landscape, rotation: 0 })
		expect(drawn).toBe(explicit)
	})

	it("does not touch sideways fields, initials, or typed text", async () => {
		const sideways = await mergedContent({
			signatureValue: portrait,
			rotation: 270,
			width: 60,
			height: 200,
		})
		const sidewaysAgain = await mergedContent({
			signatureValue: portrait,
			rotation: 270,
			width: 60,
			height: 200,
			fieldType: "signature",
		})
		expect(sideways).toBe(sidewaysAgain)
		const initials = await mergedContent({ signatureValue: portrait, fieldType: "initials" })
		const initialsPlain = await mergedContent({
			signatureValue: portrait,
			fieldType: "initials",
			rotation: 0,
		})
		expect(initials).toBe(initialsPlain)
		// initials with a portrait image would equal the upright portrait drawing
		const uprightPortrait = await mergedContent({ signatureValue: portrait, fieldType: "initials" })
		expect(initials).toBe(uprightPortrait)
	})

	it("agrees with the preview rule on the effective rotation", async () => {
		const ink = await signatureInkBox(portrait)
		const field = { type: "signature", rotation: 0, width: 200, height: 60, signatureType: "drawn" }
		expect(effectiveSignatureRotation(0, signatureAutoRotation(field, ink))).toBe(270)
		expect(
			effectiveSignatureRotation(180, signatureAutoRotation({ ...field, rotation: 180 }, ink))
		).toBe(90)
	})
})

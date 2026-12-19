import { deflateSync } from "node:zlib"
import { describe, expect, it } from "vitest"

import {
	decodePngToRgba,
	effectiveSignatureRotation,
	inkBoxFromRgba,
	signatureAutoRotation,
	signatureInkBox,
} from "./signature-orientation"

/** Minimal 8-bit RGBA PNG writer (filter 0) for fixtures. */
function crc32(buf: Uint8Array): number {
	let c = ~0
	for (const b of buf) {
		c ^= b
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
	}
	return ~c >>> 0
}
function chunk(type: string, data: Uint8Array): Uint8Array {
	const out = new Uint8Array(12 + data.length)
	const v = new DataView(out.buffer)
	v.setUint32(0, data.length)
	out.set(new TextEncoder().encode(type), 4)
	out.set(data, 8)
	v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
	return out
}
function pngDataUrl(
	width: number,
	height: number,
	pixel: (x: number, y: number) => [number, number, number, number]
): string {
	const raw = new Uint8Array((width * 4 + 1) * height)
	for (let y = 0; y < height; y++) {
		raw[y * (width * 4 + 1)] = 0
		for (let x = 0; x < width; x++) raw.set(pixel(x, y), y * (width * 4 + 1) + 1 + x * 4)
	}
	const ihdr = new Uint8Array(13)
	const v = new DataView(ihdr.buffer)
	v.setUint32(0, width)
	v.setUint32(4, height)
	ihdr[8] = 8
	ihdr[9] = 6
	const parts = [
		new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk("IHDR", ihdr),
		chunk("IDAT", new Uint8Array(deflateSync(raw))),
		chunk("IEND", new Uint8Array()),
	]
	const total = parts.reduce((n, p) => n + p.length, 0)
	const bytes = new Uint8Array(total)
	let at = 0
	for (const p of parts) {
		bytes.set(p, at)
		at += p.length
	}
	return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`
}

const clear: [number, number, number, number] = [0, 0, 0, 0]
const black: [number, number, number, number] = [0, 0, 0, 255]
const white: [number, number, number, number] = [255, 255, 255, 255]

// A vertical stroke drawn on a WIDE pad canvas (500×200): the image is landscape, the ink is portrait.
const drawnVerticalOnWidePad = pngDataUrl(500, 200, (x, y) =>
	(x >= 240 && x <= 258 && y >= 10 && y <= 190) || (x >= 200 && x <= 300 && y >= 150 && y <= 160)
		? black
		: clear
)
const drawnHorizontalOnWidePad = pngDataUrl(500, 200, (x, y) =>
	y >= 95 && y <= 105 && x >= 20 && x <= 480 ? black : clear
)
// Portrait upload kept with its white paper background.
const uploadPortraitOpaque = pngDataUrl(120, 300, (x, y) =>
	x >= 55 && x <= 65 && y >= 10 && y <= 290 ? [20, 20, 60, 255] : white
)
// Near-square ink.
const squareInk = pngDataUrl(200, 200, (x, y) =>
	x >= 50 && x <= 150 && y >= 50 && y <= 150 ? black : clear
)

const horizontalField = { type: "signature", rotation: 0, width: 200, height: 60 }

describe("signature ink box", () => {
	it("measures the ink, not the saved pad canvas", async () => {
		const bytes = Uint8Array.from(Buffer.from(drawnVerticalOnWidePad.split(",")[1]!, "base64"))
		const raster = await decodePngToRgba(bytes)
		expect(raster?.width).toBe(500)
		expect(raster?.height).toBe(200)
		expect(inkBoxFromRgba(raster!)).toEqual({ width: 101, height: 181 })
	})

	it("treats near-white paper as background on opaque uploads", async () => {
		expect(await signatureInkBox(uploadPortraitOpaque)).toEqual({ width: 11, height: 281 })
	})

	it("returns null for images it cannot read (e.g. the SVG plotting sample)", async () => {
		expect(await signatureInkBox("data:image/svg+xml;charset=utf-8,%3Csvg/%3E")).toBeNull()
		expect(await signatureInkBox("data:image/png;base64,AAAA")).toBeNull()
	})
})

describe("signatureAutoRotation", () => {
	it("turns a portrait signature 90° counter-clockwise in a horizontal signature field", async () => {
		expect(
			signatureAutoRotation(horizontalField, await signatureInkBox(uploadPortraitOpaque))
		).toBe(270)
	})

	it("turns a vertical drawn signature saved on a wide pad", async () => {
		expect(
			signatureAutoRotation(horizontalField, await signatureInkBox(drawnVerticalOnWidePad))
		).toBe(270)
	})

	it("leaves a horizontal signature alone", async () => {
		expect(
			signatureAutoRotation(horizontalField, await signatureInkBox(drawnHorizontalOnWidePad))
		).toBe(0)
	})

	it("leaves near-square ink alone", async () => {
		expect(signatureAutoRotation(horizontalField, await signatureInkBox(squareInk))).toBe(0)
	})

	it("accepts the UI field type and a field rotated 180°", async () => {
		const ink = await signatureInkBox(drawnVerticalOnWidePad)
		expect(signatureAutoRotation({ ...horizontalField, type: "SIGNATURE" }, ink)).toBe(270)
		expect(signatureAutoRotation({ ...horizontalField, rotation: 180 }, ink)).toBe(270)
	})

	it("never turns sideways fields (90/270, including land-margin fields)", async () => {
		const ink = await signatureInkBox(drawnVerticalOnWidePad)
		expect(signatureAutoRotation({ ...horizontalField, rotation: 90 }, ink)).toBe(0)
		expect(
			signatureAutoRotation({ type: "signature", rotation: 270, width: 60, height: 200 }, ink)
		).toBe(0)
		expect(signatureAutoRotation({ ...horizontalField, rotation: 270 }, ink)).toBe(0)
	})

	it("never turns initials, typed signatures, or fields taller than wide", async () => {
		const ink = await signatureInkBox(drawnVerticalOnWidePad)
		expect(signatureAutoRotation({ ...horizontalField, type: "initials" }, ink)).toBe(0)
		expect(signatureAutoRotation({ ...horizontalField, type: "INITIAL" }, ink)).toBe(0)
		expect(signatureAutoRotation({ ...horizontalField, signatureType: "typed" }, ink)).toBe(0)
		expect(signatureAutoRotation({ ...horizontalField, width: 60, height: 200 }, ink)).toBe(0)
		expect(signatureAutoRotation(horizontalField, null)).toBe(0)
	})
})

describe("effectiveSignatureRotation", () => {
	it("adds the auto turn to the field's own rotation", () => {
		expect(effectiveSignatureRotation(0, 270)).toBe(270)
		expect(effectiveSignatureRotation(180, 270)).toBe(90)
		expect(effectiveSignatureRotation(0, 0)).toBe(0)
		expect(effectiveSignatureRotation(90, 0)).toBe(90)
		expect(effectiveSignatureRotation(undefined, 0)).toBe(0)
	})
})

import { describe, expect, it } from "vitest"

import {
	DEFAULT_INK_CONTRAST_THRESHOLD,
	alphaBounds,
	cropImageData,
	imageHasVisibleAlpha,
	imageHasVisibleInk,
	inkBounds,
	isAllowedSignatureImageFile,
	isHeicSignatureFile,
	keyBackgroundToAlpha,
	sampleBackgroundRgb,
} from "./remove-signature-background"

function canvas(width: number, height: number, fill: [number, number, number, number] = [255, 255, 255, 255]) {
	const data = new Uint8ClampedArray(width * height * 4)
	for (let i = 0; i < data.length; i += 4) {
		data[i] = fill[0]
		data[i + 1] = fill[1]
		data[i + 2] = fill[2]
		data[i + 3] = fill[3]
	}
	return { data, width, height }
}

function setPixel(
	image: { data: Uint8ClampedArray; width: number },
	x: number,
	y: number,
	rgba: [number, number, number, number]
) {
	const i = (y * image.width + x) * 4
	image.data[i] = rgba[0]
	image.data[i + 1] = rgba[1]
	image.data[i + 2] = rgba[2]
	image.data[i + 3] = rgba[3]
}

describe("signature background keying", () => {
	it("samples the background from the edge pixels", () => {
		const image = canvas(6, 4, [240, 240, 240, 255])
		setPixel(image, 0, 0, [200, 200, 200, 255])
		const [r, g, b] = sampleBackgroundRgb(image.data, image.width, image.height)
		expect(r).toBeGreaterThan(230)
		expect(g).toBeGreaterThan(230)
		expect(b).toBeGreaterThan(230)
	})

	it("makes near-white paper transparent and keeps blue ink colour", () => {
		const image = canvas(20, 12, [250, 250, 248, 255])
		for (let y = 4; y <= 7; y++) {
			for (let x = 6; x <= 13; x++) {
				setPixel(image, x, y, [20, 40, 180, 255])
			}
		}

		const keyed = keyBackgroundToAlpha(image, DEFAULT_INK_CONTRAST_THRESHOLD)
		const paper = (2 * keyed.width + 2) * 4
		expect(keyed.data[paper + 3]).toBe(0)

		const ink = (5 * keyed.width + 8) * 4
		expect(keyed.data[ink + 3]).toBeGreaterThan(200)
		// De-blended ink stays blue, not forced to black.
		expect(keyed.data[ink + 2]).toBeGreaterThan(keyed.data[ink] ?? 0)
		expect(keyed.data[ink] ?? 0).toBeLessThan(80)
	})

	it("crops to the ink with padding", () => {
		const image = canvas(40, 20, [255, 255, 255, 255])
		setPixel(image, 10, 8, [0, 0, 0, 255])
		expect(inkBounds(image, DEFAULT_INK_CONTRAST_THRESHOLD, 2)).toEqual({
			x: 8,
			y: 6,
			width: 5,
			height: 5,
		})
	})

	it("crops a keyed image by alpha so dark ink is not lost against transparent edges", () => {
		const image = canvas(40, 20, [255, 255, 255, 255])
		for (let y = 8; y <= 11; y++) {
			for (let x = 10; x <= 17; x++) {
				setPixel(image, x, y, [0, 0, 0, 255])
			}
		}
		const keyed = keyBackgroundToAlpha(image, DEFAULT_INK_CONTRAST_THRESHOLD)
		expect(imageHasVisibleAlpha(keyed)).toBe(true)
		expect(alphaBounds(keyed, 2)).toEqual({
			x: 8,
			y: 6,
			width: 12,
			height: 8,
		})
	})

	it("returns null bounds and no visible ink on a blank page", () => {
		const image = canvas(8, 8)
		expect(inkBounds(image, DEFAULT_INK_CONTRAST_THRESHOLD, 2)).toBeNull()
		expect(imageHasVisibleInk(image, DEFAULT_INK_CONTRAST_THRESHOLD)).toBe(false)
	})

	it("copies a cropped region without touching the source", () => {
		const image = canvas(4, 2, [255, 255, 255, 255])
		setPixel(image, 1, 1, [10, 20, 30, 255])
		const cropped = cropImageData(image, { x: 1, y: 1, width: 1, height: 1 })
		expect(cropped.width).toBe(1)
		expect(cropped.height).toBe(1)
		expect(Array.from(cropped.data.slice(0, 4))).toEqual([10, 20, 30, 255])
		expect(image.data[0]).toBe(255)
	})

	it("uses a higher threshold to drop faint shadow pixels", () => {
		const image = canvas(16, 8, [255, 255, 255, 255])
		for (let x = 2; x <= 5; x++) setPixel(image, x, 3, [0, 0, 0, 255])
		for (let x = 10; x <= 13; x++) setPixel(image, x, 3, [210, 210, 210, 255])

		const gentle = keyBackgroundToAlpha(image, 6)
		const aggressive = keyBackgroundToAlpha(image, 40)
		const shadow = (3 * image.width + 11) * 4
		expect((gentle.data[shadow + 3] ?? 0) > 0 || imageHasVisibleInk(gentle, 6)).toBe(true)
		expect(aggressive.data[shadow + 3]).toBe(0)
	})
})

describe("signature upload file guards", () => {
	it("accepts PNG and JPEG by type or extension", () => {
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.png", { type: "image/png" }))).toBe(true)
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.jpg", { type: "image/jpeg" }))).toBe(true)
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.JPG", { type: "" }))).toBe(true)
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.gif", { type: "image/gif" }))).toBe(false)
		expect(isAllowedSignatureImageFile(new File(["x"], "mark.pdf", { type: "application/pdf" }))).toBe(
			false
		)
	})

	it("detects HEIC photos", () => {
		expect(isHeicSignatureFile(new File(["x"], "photo.heic", { type: "image/heic" }))).toBe(true)
		expect(isHeicSignatureFile(new File(["x"], "photo.HEIC", { type: "" }))).toBe(true)
		expect(isHeicSignatureFile(new File(["x"], "mark.png", { type: "image/png" }))).toBe(false)
	})
})

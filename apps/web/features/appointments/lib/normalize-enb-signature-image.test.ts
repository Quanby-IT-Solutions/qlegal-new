import { describe, expect, it } from "vitest"

import { inkBounds } from "./normalize-enb-signature-image"

function whiteCanvas(width: number, height: number): ImageData {
	return {
		width,
		height,
		data: new Uint8ClampedArray(width * height * 4).fill(255),
		colorSpace: "srgb",
	} as ImageData
}

describe("inkBounds", () => {
	it("crops to the ink and keeps a small padding", () => {
		const image = whiteCanvas(40, 20)
		const x = 10
		const y = 8
		const i = (y * image.width + x) * 4
		image.data[i] = 0
		image.data[i + 1] = 0
		image.data[i + 2] = 0
		image.data[i + 3] = 255

		expect(inkBounds(image, 2)).toEqual({ x: 8, y: 6, width: 5, height: 5 })
	})

	it("returns null when the image is blank", () => {
		expect(inkBounds(whiteCanvas(8, 8), 2)).toBeNull()
	})
})

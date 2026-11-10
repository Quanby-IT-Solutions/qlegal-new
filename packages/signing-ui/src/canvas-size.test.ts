import { describe, expect, it } from "vitest"

import { computeCanvasBackingSize } from "./canvas-size.js"

describe("computeCanvasBackingSize", () => {
	it("matches the backing store's aspect ratio to the CSS box", () => {
		const size = computeCanvasBackingSize({
			cssWidth: 700,
			cssHeight: 200,
			devicePixelRatio: 1,
		})

		expect(size).not.toBeNull()
		expect(size!.width / size!.height).toBeCloseTo(700 / 200, 5)
	})

	it("keeps the aspect ratio at every pixel ratio", () => {
		for (const dpr of [1, 1.5, 2, 3]) {
			const size = computeCanvasBackingSize({
				cssWidth: 363,
				cssHeight: 200,
				devicePixelRatio: dpr,
			})!

			expect(size.width / size.height).toBeCloseTo(363 / 200, 2)
		}
	})

	it("scales the buffer by the device pixel ratio", () => {
		const size = computeCanvasBackingSize({
			cssWidth: 400,
			cssHeight: 200,
			devicePixelRatio: 2,
		})

		expect(size).toEqual({ width: 800, height: 400, ratio: 2 })
	})

	it("caps the ratio so a 3x screen does not allocate an oversized buffer", () => {
		const size = computeCanvasBackingSize({
			cssWidth: 400,
			cssHeight: 200,
			devicePixelRatio: 3,
		})

		expect(size!.ratio).toBe(2)
		expect(size!.width).toBe(800)
	})

	it("never scales below 1, so a reported ratio under 1 cannot shrink the buffer", () => {
		const size = computeCanvasBackingSize({
			cssWidth: 400,
			cssHeight: 200,
			devicePixelRatio: 0.5,
		})

		expect(size!.ratio).toBe(1)
		expect(size!.width).toBe(400)
	})

	it("treats a missing ratio as 1 rather than collapsing the buffer to nothing", () => {
		const size = computeCanvasBackingSize({
			cssWidth: 400,
			cssHeight: 200,
			devicePixelRatio: 0,
		})

		expect(size!.ratio).toBe(1)
	})

	it("returns null for a zero measurement taken before layout settles", () => {
		expect(
			computeCanvasBackingSize({
				cssWidth: 0,
				cssHeight: 200,
				devicePixelRatio: 2,
			})
		).toBeNull()
	})

	it("reproduces the distortion the fixed 500x200 buffer caused", () => {
		// The old buffer was 500x200 regardless of the box it was stretched to.
		const stretched = 700 / 500
		expect(stretched).toBeCloseTo(1.4, 5)

		const fixed = computeCanvasBackingSize({
			cssWidth: 700,
			cssHeight: 200,
			devicePixelRatio: 1,
		})!

		// Now the two agree, so nothing is stretched.
		expect(fixed.width / 700).toBeCloseTo(fixed.height / 200, 5)
	})
})

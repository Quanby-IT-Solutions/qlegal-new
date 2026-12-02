/**
 * The keyer on generated images. Each case is one way a phone photo of a
 * signature goes wrong: uneven light, paper grain, a desk in the corner,
 * specks, a shadow along the edge, ruled paper, coloured ink.
 */

import { describe, expect, it } from "vitest"

import {
	analyzeSignaturePixels,
	BLACK_INK,
	BLUE_INK,
	isTransparentSignatureSource,
	maskThresholds,
	renderSignatureInk,
	resolveInkColor,
	type KeyedSignature,
	type PixelImage,
} from "./signature-keyer"

type Rgba = [number, number, number, number]

function image(width: number, height: number, paint: (x: number, y: number) => Rgba): PixelImage {
	const data = new Uint8ClampedArray(width * height * 4)
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const [r, g, b, a] = paint(x, y)
			const i = (y * width + x) * 4
			data[i] = r
			data[i + 1] = g
			data[i + 2] = b
			data[i + 3] = a
		}
	}
	return { data, width, height }
}

const gray = (v: number): Rgba => [v, v, v, 255]

/** Deterministic grain so a test cannot flake. */
function seededNoise(seed: number): () => number {
	let s = seed >>> 0
	return () => {
		s = (s * 1664525 + 1013904223) >>> 0
		return s / 0x100000000
	}
}

function key(
	source: PixelImage,
	strength = 50,
	mode: "auto" | "black" | "blue" = "auto"
): KeyedSignature {
	const keyed = renderSignatureInk(analyzeSignaturePixels(source), strength, mode)
	if (!keyed) throw new Error("expected ink")
	return keyed
}

/** Alpha of a source pixel in the keyed output, 0 when it was cropped away. */
function alphaAt(keyed: KeyedSignature, x: number, y: number): number {
	const { bounds, image: out } = keyed
	const lx = x - bounds.x
	const ly = y - bounds.y
	if (lx < 0 || ly < 0 || lx >= out.width || ly >= out.height) return 0
	return out.data[(ly * out.width + lx) * 4 + 3] ?? 0
}

describe("signature keyer", () => {
	it("keeps a 1px line under vignetting and clears the paper", () => {
		const source = image(300, 200, (x, y) => {
			const r = Math.hypot((x - 150) / 150, (y - 100) / 100) / Math.SQRT2
			const paper = 230 - 70 * r * r
			return y === 100 && x >= 50 && x <= 250 ? gray(paper * 0.15) : gray(paper)
		})
		const keyed = key(source)

		expect(alphaAt(keyed, 150, 100)).toBeGreaterThan(128)
		expect(alphaAt(keyed, 60, 100)).toBeGreaterThan(128)
		expect(keyed.bounds.y).toBeGreaterThanOrEqual(80)
		expect(keyed.bounds.y + keyed.bounds.height).toBeLessThanOrEqual(121)
		for (let y = keyed.bounds.y; y < keyed.bounds.y + keyed.bounds.height; y++) {
			if (Math.abs(y - 100) <= 1) continue
			expect(alphaAt(keyed, 150, y)).toBe(0)
		}
	})

	it("drops paper grain and keeps the stroke", () => {
		const noise = seededNoise(7)
		const source = image(320, 200, (x, y) => {
			const stroke =
				Math.abs(y - (100 + Math.round(20 * Math.sin(x / 30)))) <= 1 && x >= 40 && x <= 280
			return stroke ? gray(40) : gray(200 + Math.round((noise() - 0.5) * 24))
		})
		const keyed = key(source)

		let strayInk = 0
		let paperPixels = 0
		for (let y = 0; y < 200; y++) {
			for (let x = 0; x < 320; x++) {
				const nearStroke =
					Math.abs(y - (100 + Math.round(20 * Math.sin(x / 30)))) <= 3 && x >= 38 && x <= 282
				if (nearStroke) continue
				paperPixels++
				if (alphaAt(keyed, x, y) > 0) strayInk++
			}
		}
		expect(strayInk / paperPixels).toBeLessThan(0.002)
		expect(alphaAt(keyed, 160, 100 + Math.round(20 * Math.sin(160 / 30)))).toBeGreaterThan(128)
	})

	it("crops away a dark corner shadow", () => {
		const source = image(300, 220, (x, y) => {
			if (x + y < 90) return gray(20)
			return y >= 150 && y <= 151 && x >= 120 && x <= 260 ? gray(35) : gray(215)
		})
		const keyed = key(source)

		expect(keyed.bounds.x).toBeGreaterThanOrEqual(90)
		expect(keyed.bounds.y).toBeGreaterThanOrEqual(120)
		expect(alphaAt(keyed, 10, 10)).toBe(0)
		expect(alphaAt(keyed, 200, 150)).toBeGreaterThan(128)
	})

	it("removes isolated specks", () => {
		const specks = [
			[20, 20],
			[280, 30],
			[30, 180],
			[270, 170],
			[150, 30],
		]
		const source = image(300, 200, (x, y) => {
			if (specks.some(([sx, sy]) => sx === x && sy === y)) return gray(40)
			return y >= 100 && y <= 102 && x >= 80 && x <= 220 ? gray(30) : gray(235)
		})
		const keyed = key(source)

		for (const [sx, sy] of specks) expect(alphaAt(keyed, sx!, sy!)).toBe(0)
		expect(alphaAt(keyed, 150, 101)).toBeGreaterThan(128)
	})

	it("drops a dark band along the edge when other ink exists", () => {
		const source = image(300, 200, (x, y) => {
			if (y <= 6) return gray(90)
			return y >= 120 && y <= 122 && x >= 60 && x <= 240 ? gray(30) : gray(230)
		})
		const keyed = key(source)

		expect(alphaAt(keyed, 150, 3)).toBe(0)
		expect(keyed.bounds.y).toBeGreaterThanOrEqual(90)
		expect(alphaAt(keyed, 150, 121)).toBeGreaterThan(128)
	})

	it("drops a faint ruled line but keeps the ink that crosses it", () => {
		const source = image(300, 200, (x, y) => {
			const crossing = Math.abs(x - 150) <= 1 && y >= 50 && y <= 150
			const second = y >= 70 && y <= 72 && x >= 120 && x <= 190
			if (crossing || second) return gray(20)
			if (y === 100) return gray(200)
			return gray(242)
		})
		const keyed = key(source)

		expect(alphaAt(keyed, 20, 100)).toBe(0)
		expect(alphaAt(keyed, 280, 100)).toBe(0)
		expect(keyed.bounds.width).toBeLessThan(200)
		expect(alphaAt(keyed, 150, 100)).toBeGreaterThan(128)
		expect(alphaAt(keyed, 150, 60)).toBeGreaterThan(128)
	})

	it("colours blue pens dark blue and neutral pens near-black, with RGB filled under transparency", () => {
		const stroke = (ink: Rgba) =>
			image(240, 160, (x, y) => (y >= 78 && y <= 81 && x >= 40 && x <= 200 ? ink : gray(245)))

		const blue = key(stroke([30, 60, 170, 255]))
		expect(blue.inkColor).toEqual(BLUE_INK)
		const neutral = key(stroke([28, 28, 30, 255]))
		expect(neutral.inkColor).toEqual(BLACK_INK)
		expect(key(stroke([30, 60, 170, 255]), 50, "black").inkColor).toEqual(BLACK_INK)
		expect(key(stroke([28, 28, 30, 255]), 50, "blue").inkColor).toEqual(BLUE_INK)

		const { data } = blue.image
		for (let i = 0; i < data.length; i += 4) {
			expect([data[i], data[i + 1], data[i + 2]]).toEqual([...BLUE_INK])
		}
		expect(Array.from(data).some((value, i) => i % 4 === 3 && value === 0)).toBe(true)
	})

	it("keeps a signature that runs off the edge when it is the only ink", () => {
		const source = image(300, 200, (x, y) =>
			y >= 99 && y <= 101 && x <= 160 ? gray(30) : gray(232)
		)
		const keyed = key(source)

		expect(keyed.bounds.x).toBe(0)
		expect(alphaAt(keyed, 0, 100)).toBeGreaterThan(128)
		expect(alphaAt(keyed, 150, 100)).toBeGreaterThan(128)
	})

	it("drops a solid dark blob but keeps a straight stroke that also fills its bounding box", () => {
		const source = image(300, 200, (x, y) => {
			if (x >= 20 && x <= 70 && y >= 20 && y <= 70) return gray(40) // 51x51 solid patch
			return y >= 140 && y <= 142 && x >= 90 && x <= 260 ? gray(30) : gray(235)
		})
		const keyed = key(source)

		expect(alphaAt(keyed, 45, 45)).toBe(0)
		expect(keyed.bounds.x).toBeGreaterThanOrEqual(70)
		expect(alphaAt(keyed, 170, 141)).toBeGreaterThan(128)
	})

	it("finds no ink on blank or grainy paper", () => {
		expect(renderSignatureInk(analyzeSignaturePixels(image(200, 150, () => gray(238))))).toBeNull()
		const noise = seededNoise(11)
		const grainy = image(200, 150, () => gray(190 + Math.round((noise() - 0.5) * 20)))
		expect(renderSignatureInk(analyzeSignaturePixels(grainy))).toBeNull()
	})

	it("leaves an already transparent PNG unkeyed and only recolours it", () => {
		const source = image(200, 100, (x, y) =>
			y >= 48 && y <= 52 && x >= 30 && x <= 170 ? [250, 250, 250, 255] : [0, 0, 0, 0]
		)
		expect(isTransparentSignatureSource(source)).toBe(true)
		const analysis = analyzeSignaturePixels(source)
		expect(analysis.kind).toBe("transparent")
		const keyed = renderSignatureInk(analysis, 100, "auto")
		expect(keyed?.inkColor).toEqual(BLACK_INK)
		expect(keyed && alphaAt(keyed, 100, 50)).toBe(255)
	})

	it("treats an opaque photo as opaque", () => {
		expect(isTransparentSignatureSource(image(50, 50, () => gray(200)))).toBe(false)
	})

	it("raises both hysteresis thresholds as the slider moves towards More", () => {
		const less = maskThresholds(0.02, 0.02, 0)
		const mid = maskThresholds(0.02, 0.02, 50)
		const more = maskThresholds(0.02, 0.02, 100)
		expect(less.hi).toBeLessThan(mid.hi)
		expect(mid.hi).toBeLessThan(more.hi)
		expect(less.lo).toBeLessThan(more.lo)
		expect(mid.lo).toBeLessThan(mid.hi)
	})

	it("darkens other coloured pens instead of forcing them black", () => {
		const red = resolveInkColor("auto", [200, 40, 40])
		expect(red).not.toEqual(BLACK_INK)
		expect(red[0]).toBeGreaterThan(red[2])
	})
})

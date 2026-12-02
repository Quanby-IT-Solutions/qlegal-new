import { describe, expect, it } from "vitest"

import { computeCappedFitWidthScale, computeFitScale } from "./fit-scale.js"

/** US Letter at 72dpi, the usual case. */
const LETTER = { width: 612, height: 792 }

describe("computeFitScale", () => {
	it("fits the width on a phone, ignoring how tall the container is", () => {
		const available = { width: 344, height: 500 }

		expect(computeFitScale({ fitMode: "width", available, page: LETTER })).toBeCloseTo(344 / 612, 5)
	})

	it("gives a bigger result than page-fit when the container is narrow", () => {
		// The whole point: on a phone the height is not what limits the document,
		// so fitting the page shrinks it for no reason.
		const available = { width: 344, height: 400 }

		const width = computeFitScale({ fitMode: "width", available, page: LETTER })!
		const page = computeFitScale({ fitMode: "page", available, page: LETTER })!

		expect(width).toBeGreaterThan(page)
	})

	it("is unaffected by container height in width mode", () => {
		const short = computeFitScale({
			fitMode: "width",
			available: { width: 344, height: 200 },
			page: LETTER,
		})
		const tall = computeFitScale({
			fitMode: "width",
			available: { width: 344, height: 2000 },
			page: LETTER,
		})

		expect(short).toBe(tall)
	})

	it("still fits the whole page in page mode", () => {
		const available = { width: 1000, height: 600 }

		// Height binds here, so page mode must pick it.
		expect(computeFitScale({ fitMode: "page", available, page: LETTER })).toBeCloseTo(600 / 792, 5)
	})

	it("never enlarges past the cap", () => {
		const available = { width: 10_000, height: 10_000 }

		expect(computeFitScale({ fitMode: "width", available, page: LETTER })).toBe(2.5)
		expect(computeFitScale({ fitMode: "page", available, page: LETTER })).toBe(2.5)
	})

	it("returns null rather than an unreadable scale", () => {
		// 40px of width for a 612pt page would be ~0.065.
		expect(
			computeFitScale({ fitMode: "width", available: { width: 40, height: 800 }, page: LETTER })
		).toBeNull()
	})

	it("returns null when the page size is not known yet", () => {
		// The page dimensions arrive asynchronously; before they do, the caller
		// must keep its current zoom rather than snap somewhere arbitrary.
		expect(
			computeFitScale({
				fitMode: "width",
				available: { width: 344, height: 600 },
				page: { width: 0, height: 0 },
			})
		).toBeNull()
	})

	it("returns null when the container has not been measured", () => {
		expect(
			computeFitScale({ fitMode: "page", available: { width: 0, height: 0 }, page: LETTER })
		).toBeNull()
	})

	it("falls back to width when the container has no usable height", () => {
		// A container that has not settled its height yet should still produce a
		// sensible document rather than nothing.
		const result = computeFitScale({
			fitMode: "page",
			available: { width: 344, height: 0 },
			page: LETTER,
		})

		expect(result).toBeCloseTo(344 / 612, 5)
	})

	it("handles a landscape page, where height can still bind in width mode", () => {
		const landscape = { width: 792, height: 612 }
		const available = { width: 344, height: 600 }

		// Width mode is deliberately indifferent to height even here.
		expect(computeFitScale({ fitMode: "width", available, page: landscape })).toBeCloseTo(
			344 / 792,
			5
		)
	})
})

describe("computeCappedFitWidthScale", () => {
	it("shrinks to fit a pane narrower than the page", () => {
		expect(computeCappedFitWidthScale(344, LETTER.width)).toBeCloseTo(344 / 612, 5)
	})

	it("never enlarges past 100% when the pane is wider than the page", () => {
		expect(computeCappedFitWidthScale(1200, LETTER.width)).toBe(1)
	})

	it("stays at 100% when the pane matches the page", () => {
		expect(computeCappedFitWidthScale(LETTER.width, LETTER.width)).toBe(1)
	})

	it("returns 100% when the pane or page size is not usable yet", () => {
		expect(computeCappedFitWidthScale(0, LETTER.width)).toBe(1)
		expect(computeCappedFitWidthScale(800, 0)).toBe(1)
		expect(computeCappedFitWidthScale(-10, LETTER.width)).toBe(1)
	})
})

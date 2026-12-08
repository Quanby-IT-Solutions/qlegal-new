import { describe, expect, it } from "vitest"

import { computeRenGalleryGeometry, preferredGalleryColumns } from "./ren-gallery-geometry"

describe("preferredGalleryColumns", () => {
	it("uses Meet-ish breakpoints for common counts", () => {
		expect(preferredGalleryColumns(1)).toBe(1)
		expect(preferredGalleryColumns(2)).toBe(2)
		expect(preferredGalleryColumns(3)).toBe(2)
		expect(preferredGalleryColumns(4)).toBe(2)
		expect(preferredGalleryColumns(5)).toBe(3)
		expect(preferredGalleryColumns(8)).toBe(3)
		expect(preferredGalleryColumns(9)).toBe(3)
		expect(preferredGalleryColumns(10)).toBe(4)
	})
})

describe("computeRenGalleryGeometry", () => {
	it("lays out eight people in a wide stage with 3+ columns, not a 2x4 pancake stack", () => {
		const geometry = computeRenGalleryGeometry({
			count: 8,
			width: 1280,
			height: 720,
			gap: 8,
		})
		expect(geometry.columns).toBeGreaterThanOrEqual(3)
		expect(geometry.columns).toBeLessThanOrEqual(4)
		expect(geometry.rows).toBeLessThanOrEqual(3)
		expect(geometry.tileWidth / geometry.tileHeight).toBeCloseTo(16 / 9, 1)
	})

	it("uses a single tile for one participant", () => {
		const geometry = computeRenGalleryGeometry({
			count: 1,
			width: 960,
			height: 540,
		})
		expect(geometry).toMatchObject({ columns: 1, rows: 1 })
	})

	it("uses two columns for two participants on a wide stage", () => {
		const geometry = computeRenGalleryGeometry({
			count: 2,
			width: 1280,
			height: 720,
		})
		expect(geometry.columns).toBe(2)
		expect(geometry.rows).toBe(1)
	})

	it("falls back safely when the stage has no size yet", () => {
		expect(computeRenGalleryGeometry({ count: 8, width: 0, height: 0 })).toEqual({
			columns: 1,
			rows: 1,
			tileWidth: 0,
			tileHeight: 0,
		})
	})
})

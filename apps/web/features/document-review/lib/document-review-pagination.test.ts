import { describe, expect, it } from "vitest"

import { clampPage, pageCount, pageWindow } from "./document-review-pagination"

describe("pageCount / clampPage", () => {
	it("keeps at least one page and clamps out-of-range pages", () => {
		expect(pageCount(0, 9)).toBe(1)
		expect(pageCount(22, 9)).toBe(3)
		expect(clampPage(5, 22, 9)).toBe(3)
		expect(clampPage(0, 22, 9)).toBe(1)
	})
})

describe("pageWindow", () => {
	it("lists every page when there are few", () => {
		expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5])
	})

	it("collapses runs on either side of the current page", () => {
		expect(pageWindow(1, 12)).toEqual([1, 2, 3, 4, 5, "ellipsis-end", 12])
		expect(pageWindow(6, 12)).toEqual([1, "ellipsis-start", 5, 6, 7, "ellipsis-end", 12])
		expect(pageWindow(12, 12)).toEqual([1, "ellipsis-start", 8, 9, 10, 11, 12])
	})
})

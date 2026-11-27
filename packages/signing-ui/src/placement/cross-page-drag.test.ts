import { describe, expect, it } from "vitest"

import {
	clampFieldToPage,
	clientToPagePoint,
	pageUnderPointer,
	resolveFieldDrag,
	targetToOriginOffset,
	type PageBox,
} from "./cross-page-drag.js"

/** A portrait letter page, then a landscape one, 16px apart, at a given zoom. */
function pagesAt(scale: number): PageBox[] {
	const first = { pageNumber: 1, left: 40, top: 20, width: 612 * scale, height: 792 * scale }
	return [
		first,
		{
			pageNumber: 2,
			left: 40,
			top: first.top + first.height + 16,
			width: 792 * scale,
			height: 612 * scale,
		},
	]
}

const size = { width: 160, height: 48 }
const fieldable = () => true

describe("pageUnderPointer", () => {
	it("returns the page that contains the pointer", () => {
		const pages = pagesAt(1)
		expect(pageUnderPointer(pages, 100, 30)?.pageNumber).toBe(1)
		expect(pageUnderPointer(pages, 100, 900)?.pageNumber).toBe(2)
	})

	it("snaps a pointer in the gutter to the nearest page", () => {
		const pages = pagesAt(1)
		// Page 1 ends at 812, page 2 starts at 828.
		expect(pageUnderPointer(pages, 100, 815)?.pageNumber).toBe(1)
		expect(pageUnderPointer(pages, 100, 826)?.pageNumber).toBe(2)
		// Exactly halfway: the lower page, every time.
		expect(pageUnderPointer(pages, 100, 820)?.pageNumber).toBe(1)
	})

	it("snaps a pointer past the document to the closest page", () => {
		const pages = pagesAt(1)
		expect(pageUnderPointer(pages, 100, -500)?.pageNumber).toBe(1)
		expect(pageUnderPointer(pages, 100, 5000)?.pageNumber).toBe(2)
		expect(pageUnderPointer(pages, 2000, 900)?.pageNumber).toBe(2)
	})

	it("returns null with no pages", () => {
		expect(pageUnderPointer([], 0, 0)).toBeNull()
	})
})

describe("clientToPagePoint and clampFieldToPage", () => {
	it("converts client pixels into the page's PDF points at any zoom", () => {
		const [page] = pagesAt(1.5)
		expect(clientToPagePoint(page!, 40 + 150, 20 + 300, 1.5)).toEqual({ x: 100, y: 200 })
	})

	it("keeps the whole field box inside the page", () => {
		const page = { width: 792, height: 612 }
		expect(clampFieldToPage({ x: -20, y: -5 }, size, page)).toEqual({ x: 0, y: 0 })
		expect(clampFieldToPage({ x: 900, y: 900 }, size, page)).toEqual({ x: 632, y: 564 })
		expect(clampFieldToPage({ x: 100, y: 100 }, size, page)).toEqual({ x: 100, y: 100 })
	})

	it("pins a field larger than the page to the top-left", () => {
		expect(
			clampFieldToPage({ x: 50, y: 50 }, { width: 900, height: 900 }, { width: 612, height: 792 })
		).toEqual({
			x: 0,
			y: 0,
		})
	})
})

describe("resolveFieldDrag", () => {
	it("moves a field from page 1 onto page 2 in page 2's own points", () => {
		const pages = pagesAt(1)
		const target = resolveFieldDrag({
			pages,
			clientX: 40 + 300,
			clientY: pages[1]!.top + 100,
			scale: 1,
			grabOffset: { x: 10, y: 10 },
			size,
			isPageFieldable: fieldable,
		})
		expect(target).toEqual({ refused: false, pageNumber: 2, x: 290, y: 90 })
	})

	it("clamps against the target page's size, not the origin page's", () => {
		const pages = pagesAt(1)
		// Page 2 is landscape: wider than page 1, shorter.
		const target = resolveFieldDrag({
			pages,
			clientX: 40 + 790,
			clientY: pages[1]!.top + 611,
			scale: 1,
			grabOffset: { x: 10, y: 10 },
			size,
			isPageFieldable: fieldable,
		})
		expect(target).toEqual({ refused: false, pageNumber: 2, x: 792 - 160, y: 612 - 48 })
	})

	it("gives the same PDF position at every zoom", () => {
		for (const scale of [0.5, 1, 1.25, 2]) {
			const pages = pagesAt(scale)
			const target = resolveFieldDrag({
				pages,
				clientX: 40 + 300 * scale,
				clientY: pages[1]!.top + 100 * scale,
				scale,
				grabOffset: { x: 10, y: 10 },
				size,
				isPageFieldable: fieldable,
			})
			expect(target).toMatchObject({ pageNumber: 2 })
			if (target && !target.refused) {
				expect(target.x).toBeCloseTo(290)
				expect(target.y).toBeCloseTo(90)
			}
		}
	})

	it("refuses a page that cannot carry fields", () => {
		const pages = pagesAt(1)
		expect(
			resolveFieldDrag({
				pages,
				clientX: 200,
				clientY: pages[1]!.top + 50,
				scale: 1,
				grabOffset: { x: 0, y: 0 },
				size,
				isPageFieldable: pageNumber => pageNumber <= 1,
			})
		).toEqual({ refused: true, pageNumber: 2 })
	})

	it("returns null for an unusable zoom", () => {
		expect(
			resolveFieldDrag({
				pages: pagesAt(1),
				clientX: 0,
				clientY: 0,
				scale: 0,
				grabOffset: { x: 0, y: 0 },
				size,
				isPageFieldable: fieldable,
			})
		).toBeNull()
	})
})

describe("targetToOriginOffset", () => {
	it("draws a page-2 position on the page-1 overlay without a jump", () => {
		const [origin, target] = pagesAt(1.25)
		const offset = targetToOriginOffset(origin!, target!, { x: 290, y: 90 }, 1.25)
		// Converting back through page 2's box lands on the same client point.
		expect(origin!.left + offset.left).toBeCloseTo(target!.left + 290 * 1.25)
		expect(origin!.top + offset.top).toBeCloseTo(target!.top + 90 * 1.25)
	})
})

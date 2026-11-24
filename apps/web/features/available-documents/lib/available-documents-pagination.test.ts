import { describe, expect, it } from "vitest"

import {
	AVAILABLE_DOCUMENT_PAGE_SIZES,
	clampAvailableDocumentPage,
	DEFAULT_AVAILABLE_DOCUMENT_PAGE_SIZE,
	sliceAvailableDocumentPage,
} from "./available-documents-pagination"

describe("available document pagination", () => {
	const rows = Array.from({ length: 12 }, (_, index) => index + 1)

	it("defaults to 10 and offers 10, 25, and 50", () => {
		expect(DEFAULT_AVAILABLE_DOCUMENT_PAGE_SIZE).toBe(10)
		expect(AVAILABLE_DOCUMENT_PAGE_SIZES).toEqual([10, 25, 50])
	})

	it("returns one page of rows and clamps a trailing empty page", () => {
		expect(sliceAvailableDocumentPage(rows, 1, 10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
		expect(sliceAvailableDocumentPage(rows, 2, 10)).toEqual([11, 12])
		expect(clampAvailableDocumentPage(2, 10, 10)).toBe(1)
		expect(sliceAvailableDocumentPage(rows.slice(0, 10), 2, 10)).toEqual([
			1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
		])
	})

	it("uses the selected page size", () => {
		expect(sliceAvailableDocumentPage(rows, 1, 25)).toEqual(rows)
		expect(sliceAvailableDocumentPage(rows, 1, 50)).toHaveLength(12)
	})
})

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	formatDocumentReviewDateRange,
	matchesDocumentReviewDateFilter,
} from "./document-review-date-filter"

describe("matchesDocumentReviewDateFilter with a picked range", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(2026, 9, 18, 12))
	})
	afterEach(() => vi.useRealTimers())

	it("includes the whole of the first and last day", () => {
		const range = { from: new Date(2026, 9, 3, 15), to: new Date(2026, 9, 10) }
		expect(matchesDocumentReviewDateFilter(new Date(2026, 9, 3, 0, 1), range)).toBe(true)
		expect(matchesDocumentReviewDateFilter(new Date(2026, 9, 10, 23, 59), range)).toBe(true)
		expect(matchesDocumentReviewDateFilter(new Date(2026, 9, 11, 0, 1), range)).toBe(false)
	})

	it("treats one picked day as that day only, and tolerates a reversed range", () => {
		const day = new Date(2026, 9, 12)
		expect(matchesDocumentReviewDateFilter(new Date(2026, 9, 12, 9), { from: day, to: day })).toBe(
			true
		)
		const reversed = { from: new Date(2026, 9, 10), to: new Date(2026, 9, 3) }
		expect(matchesDocumentReviewDateFilter(new Date(2026, 9, 5), reversed)).toBe(true)
	})

	it("labels a day or a span, adding the year only when it is not this one", () => {
		const day = new Date(2026, 9, 12)
		expect(formatDocumentReviewDateRange({ from: day, to: day })).toBe("Oct 12")
		expect(
			formatDocumentReviewDateRange({ from: new Date(2025, 11, 30), to: new Date(2026, 0, 2) })
		).toBe("Dec 30, 2025 – Jan 2")
	})
})

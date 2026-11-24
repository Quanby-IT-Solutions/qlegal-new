import { describe, expect, it } from "vitest"

import { pageForReviewId } from "./document-review-focus"

describe("pageForReviewId", () => {
	const ids = Array.from({ length: 12 }, (_, index) => `review-${index + 1}`)

	it("returns the page that contains the review", () => {
		expect(pageForReviewId(ids, "review-1", 10)).toBe(1)
		expect(pageForReviewId(ids, "review-11", 10)).toBe(2)
		expect(pageForReviewId(ids, "missing", 10)).toBeNull()
	})
})

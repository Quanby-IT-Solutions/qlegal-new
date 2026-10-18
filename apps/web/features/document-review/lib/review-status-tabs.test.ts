import { describe, expect, it } from "vitest"

import { countReviewStatusTabs, matchesReviewStatusTab } from "./review-status-tabs"

describe("countReviewStatusTabs", () => {
	it("counts open and pending as awaiting approval and folds legacy stops into Cancelled", () => {
		const counts = countReviewStatusTabs([
			{ status: "open" },
			{ status: "open" },
			{ status: "pending" },
			{ status: "approved" },
			{ status: "rejected" },
			{ status: "declined" },
			{ status: "cancelled" },
		])

		expect(counts.all).toBe(7)
		expect(counts.for_approval).toBe(3)
		expect(counts.open).toBe(2)
		expect(counts.approved).toBe(1)
		expect(counts.cancelled).toBe(3)
		expect(counts.rejected).toBe(0)
	})
})

describe("matchesReviewStatusTab", () => {
	it("shows every stopped upload under Cancelled", () => {
		expect(matchesReviewStatusTab({ status: "declined" }, "cancelled")).toBe(true)
		expect(matchesReviewStatusTab({ status: "pending" }, "for_approval")).toBe(true)
		expect(matchesReviewStatusTab({ status: "approved" }, "for_approval")).toBe(false)
	})
})

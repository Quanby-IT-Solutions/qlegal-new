import { describe, expect, it } from "vitest"

import { countReviewStatusTabs, matchesReviewStatusTab } from "./review-status-tabs"

describe("countReviewStatusTabs", () => {
	it("counts open and pending as awaiting approval and keeps Cancelled separate from Declined", () => {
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
		expect(counts.rejected).toBe(2)
		expect(counts.declined).toBe(0)
		expect(counts.cancelled).toBe(1)
	})

	it("folds quote_sent into Approved", () => {
		const counts = countReviewStatusTabs([
			{ status: "quote_sent" },
			{ status: "quote_sent" },
			{ status: "approved" },
		])

		expect(counts.all).toBe(3)
		expect(counts.approved).toBe(3)
		expect(counts.quote_sent).toBe(0)
	})
})

describe("matchesReviewStatusTab", () => {
	it("shows declined outcomes under Declined and only cancelled under Cancelled", () => {
		expect(matchesReviewStatusTab({ status: "declined" }, "rejected")).toBe(true)
		expect(matchesReviewStatusTab({ status: "rejected" }, "rejected")).toBe(true)
		expect(matchesReviewStatusTab({ status: "declined" }, "cancelled")).toBe(false)
		expect(matchesReviewStatusTab({ status: "cancelled" }, "cancelled")).toBe(true)
		expect(matchesReviewStatusTab({ status: "pending" }, "for_approval")).toBe(true)
		expect(matchesReviewStatusTab({ status: "approved" }, "for_approval")).toBe(false)
	})

	it("shows quote_sent under Approved", () => {
		expect(matchesReviewStatusTab({ status: "quote_sent" }, "approved")).toBe(true)
		expect(matchesReviewStatusTab({ status: "approved" }, "approved")).toBe(true)
		expect(matchesReviewStatusTab({ status: "quote_sent" }, "quote_sent")).toBe(true)
	})
})

import { describe, expect, it } from "vitest"

import { countReviewStatusTabs, matchesReviewStatusTab } from "./review-status-tabs"

describe("countReviewStatusTabs", () => {
	it("buckets Available, Accepted, Quoted, Declined, Ongoing, Notarized, Cancelled", () => {
		const counts = countReviewStatusTabs([
			{ status: "open", notarizationComplete: false },
			{ status: "open", notarizationComplete: false },
			{ status: "pending", notarizationComplete: false },
			{ status: "quote_sent", notarizationComplete: false },
			{ status: "approved", notarizationComplete: false },
			{ status: "approved", notarizationComplete: true },
			{ status: "rejected", notarizationComplete: false },
			{ status: "declined", notarizationComplete: false },
			{ status: "cancelled", notarizationComplete: false },
		])

		expect(counts.all).toBe(9)
		expect(counts.open).toBe(2)
		expect(counts.pending).toBe(1)
		expect(counts.quote_sent).toBe(1)
		expect(counts.ongoing).toBe(1)
		expect(counts.notarized).toBe(1)
		expect(counts.rejected).toBe(2)
		expect(counts.cancelled).toBe(1)
	})

	it("keeps quote_sent out of Ongoing / Notarized", () => {
		const counts = countReviewStatusTabs([
			{ status: "quote_sent", notarizationComplete: false },
			{ status: "approved", notarizationComplete: false },
		])

		expect(counts.quote_sent).toBe(1)
		expect(counts.ongoing).toBe(1)
		expect(counts.notarized).toBe(0)
	})
})

describe("matchesReviewStatusTab", () => {
	it("shows declined outcomes under Declined and only cancelled under Cancelled", () => {
		expect(matchesReviewStatusTab({ status: "declined", notarizationComplete: false }, "rejected")).toBe(
			true
		)
		expect(matchesReviewStatusTab({ status: "rejected", notarizationComplete: false }, "rejected")).toBe(
			true
		)
		expect(
			matchesReviewStatusTab({ status: "declined", notarizationComplete: false }, "cancelled")
		).toBe(false)
		expect(
			matchesReviewStatusTab({ status: "cancelled", notarizationComplete: false }, "cancelled")
		).toBe(true)
	})

	it("splits approved into Ongoing vs Notarized using notarizationComplete", () => {
		expect(
			matchesReviewStatusTab({ status: "approved", notarizationComplete: false }, "ongoing")
		).toBe(true)
		expect(
			matchesReviewStatusTab({ status: "approved", notarizationComplete: true }, "notarized")
		).toBe(true)
		expect(
			matchesReviewStatusTab({ status: "approved", notarizationComplete: true }, "ongoing")
		).toBe(false)
		expect(
			matchesReviewStatusTab({ status: "quote_sent", notarizationComplete: false }, "quote_sent")
		).toBe(true)
		expect(
			matchesReviewStatusTab({ status: "quote_sent", notarizationComplete: false }, "ongoing")
		).toBe(false)
	})

	it("maps Available and Accepted to open / pending", () => {
		expect(matchesReviewStatusTab({ status: "open", notarizationComplete: false }, "open")).toBe(
			true
		)
		expect(
			matchesReviewStatusTab({ status: "pending", notarizationComplete: false }, "pending")
		).toBe(true)
		expect(matchesReviewStatusTab({ status: "open", notarizationComplete: false }, "pending")).toBe(
			false
		)
	})

	it("keeps ENP open-pool declines in Declined, not Available", () => {
		expect(
			matchesReviewStatusTab(
				{ status: "open", notarizationComplete: false, declinedByViewer: true },
				"rejected"
			)
		).toBe(true)
		expect(
			matchesReviewStatusTab(
				{ status: "open", notarizationComplete: false, declinedByViewer: true },
				"open"
			)
		).toBe(false)
		expect(
			countReviewStatusTabs([
				{ status: "open", notarizationComplete: false, declinedByViewer: true },
			]).rejected
		).toBe(1)
	})
})

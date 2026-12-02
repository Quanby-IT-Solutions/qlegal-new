import { describe, expect, it } from "vitest"

import { reviewIsReadyForEnpIenSession } from "./review-is-ready-for-enp-ien-session"

const ready = {
	status: "approved" as const,
	approvedPath: "quicksign" as const,
	activeQuicksignProjectId: "project-1",
	notarizationComplete: false,
}

describe("reviewIsReadyForEnpIenSession", () => {
	it("matches the review list and detail Open IEN session predicate", () => {
		expect(reviewIsReadyForEnpIenSession(ready)).toBe(true)
	})

	it("is false until a QuickSign project exists", () => {
		expect(
			reviewIsReadyForEnpIenSession({ ...ready, activeQuicksignProjectId: null })
		).toBe(false)
	})

	it("is false for a meeting path or an incomplete review", () => {
		expect(reviewIsReadyForEnpIenSession({ ...ready, approvedPath: "meeting" })).toBe(false)
		expect(reviewIsReadyForEnpIenSession({ ...ready, status: "quote_sent" })).toBe(false)
	})

	it("is false after notarization is complete or when no review is linked", () => {
		expect(reviewIsReadyForEnpIenSession({ ...ready, notarizationComplete: true })).toBe(false)
		expect(reviewIsReadyForEnpIenSession(null)).toBe(false)
		expect(reviewIsReadyForEnpIenSession(undefined)).toBe(false)
	})

	it("stays true while sealed-but-unpublished so Done remains reachable", () => {
		// Backend notarizationComplete waits for appointment ended; until then Open IEN stays up.
		expect(reviewIsReadyForEnpIenSession({ ...ready, notarizationComplete: false })).toBe(true)
	})
})

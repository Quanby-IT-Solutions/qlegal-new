import { describe, expect, it } from "vitest"

import {
	REVIEW_CONSULTATION_SESSION_MODES,
	REVIEW_SESSION_MODES,
	reviewSessionModesForPurpose,
	reviewStatusLabel,
	sessionModeLabel,
} from "./constants.js"

describe("reviewSessionModesForPurpose", () => {
	it("returns notarization session modes by default", () => {
		expect(reviewSessionModesForPurpose("notarization")).toEqual(REVIEW_SESSION_MODES)
		expect(reviewSessionModesForPurpose("notarization").map(m => m.value)).toEqual([
			"remote",
			"in_person",
			"hybrid",
		])
	})

	it("describes notarization modes as where the people are", () => {
		expect(REVIEW_SESSION_MODES.map(mode => [mode.value, mode.description])).toEqual([
			["remote", "You and the notary are in different locations."],
			["in_person", "You and the notary are in the same location."],
			[
				"hybrid",
				"You, the notary and the other signers may each be in the same location or in different locations.",
			],
		])
	})

	it("returns consultation-specific session modes", () => {
		expect(reviewSessionModesForPurpose("consultation")).toEqual(REVIEW_CONSULTATION_SESSION_MODES)
		expect(reviewSessionModesForPurpose("consultation")).toHaveLength(1)
		expect(reviewSessionModesForPurpose("consultation")[0]?.value).toBe("remote")
		expect(reviewSessionModesForPurpose("consultation")[0]?.label).toBe("Remote video")
		expect(reviewSessionModesForPurpose("consultation")[0]?.description).toBe(
			"Schedule a video consultation. You and the lawyer review documents together in a live session. Consultations are remote only — in-person is not available."
		)
	})
})

describe("reviewStatusLabel", () => {
	it("shows Scheduled for approved meeting reviews that are not yet complete", () => {
		expect(reviewStatusLabel("approved", "meeting", false)).toBe("Scheduled")
	})

	it("shows Completed when notarizationComplete is true for meeting path", () => {
		expect(reviewStatusLabel("approved", "meeting", true)).toBe("Completed")
	})

	it("labels ENP and client declines as Declined, separate from Cancelled", () => {
		expect(reviewStatusLabel("rejected")).toBe("Declined")
		expect(reviewStatusLabel("declined")).toBe("Declined")
		expect(reviewStatusLabel("cancelled")).toBe("Cancelled")
	})
})

describe("sessionModeLabel", () => {
	it("shows the client's choice on hybrid uploads", () => {
		expect(sessionModeLabel("hybrid", "in_person")).toBe("Hybrid - IEN")
		expect(sessionModeLabel("hybrid", "remote")).toBe("Hybrid - REN")
	})

	it("keeps plain labels when there is no hybrid choice to show", () => {
		expect(sessionModeLabel("hybrid", null)).toBe("Hybrid")
		expect(sessionModeLabel("hybrid")).toBe("Hybrid")
		expect(sessionModeLabel("remote", "in_person")).toBe(sessionModeLabel("remote"))
	})
})

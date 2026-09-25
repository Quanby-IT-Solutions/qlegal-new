import { describe, expect, it } from "vitest"

import {
	REVIEW_CONSULTATION_SESSION_MODES,
	REVIEW_SESSION_MODES,
	reviewSessionModesForPurpose,
	reviewStatusLabel,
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

	it("returns consultation-specific session modes", () => {
		expect(reviewSessionModesForPurpose("consultation")).toEqual(REVIEW_CONSULTATION_SESSION_MODES)
		expect(reviewSessionModesForPurpose("consultation")).toHaveLength(1)
		expect(reviewSessionModesForPurpose("consultation")[0]?.value).toBe("remote")
		expect(reviewSessionModesForPurpose("consultation")[0]?.label).toBe("Remote (REN)")
	})
})

describe("reviewStatusLabel", () => {
	it("shows Scheduled for approved meeting reviews that are not yet complete", () => {
		expect(reviewStatusLabel("approved", "meeting", false)).toBe("Scheduled")
	})

	it("shows Completed when notarizationComplete is true for meeting path", () => {
		expect(reviewStatusLabel("approved", "meeting", true)).toBe("Completed")
	})
})

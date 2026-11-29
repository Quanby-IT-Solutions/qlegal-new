import { describe, expect, it } from "vitest"

import { NEW_MEETING_NOTARIZATION_TYPE_OPTIONS, newMeetingNotarizationTypeOptions } from "./fixtures"

describe("QuickSign create-meeting types (RON-143)", () => {
	it("offers only the four notarial acts for a new meeting", () => {
		expect(NEW_MEETING_NOTARIZATION_TYPE_OPTIONS.map(o => o.value)).toEqual([
			"acknowledgment",
			"jurat",
			"oath_affirmation",
			"signature_witnessing",
		])
		expect(newMeetingNotarizationTypeOptions("jurat")).toBe(NEW_MEETING_NOTARIZATION_TYPE_OPTIONS)
	})

	it("keeps an existing record's own legacy type selectable", () => {
		expect(newMeetingNotarizationTypeOptions("inspection_request").map(o => o.value)).toContain(
			"inspection_request"
		)
	})
})

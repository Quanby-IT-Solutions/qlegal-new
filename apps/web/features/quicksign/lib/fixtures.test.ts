import { describe, expect, it } from "vitest"

import {
	createInitialQuickSignState,
	IEN_REVIEW_LIVE_WIZARD_STEPS,
	IEN_REVIEW_PRE_SIGNED_WIZARD_STEPS,
	NEW_MEETING_NOTARIZATION_TYPE_OPTIONS,
	newMeetingNotarizationTypeOptions,
	supportsPreSignedNotarization,
	WIZARD_STEPS,
	wizardStepsForFlow,
} from "./fixtures"

describe("supportsPreSignedNotarization", () => {
	it("allows acknowledgment and oath_affirmation only", () => {
		expect(supportsPreSignedNotarization("acknowledgment")).toBe(true)
		expect(supportsPreSignedNotarization("oath_affirmation")).toBe(true)
		expect(supportsPreSignedNotarization("jurat")).toBe(false)
	})
})

describe("wizardStepsForFlow", () => {
	it("returns default wizard steps for standard QuickSign", () => {
		expect(wizardStepsForFlow(false)).toEqual(WIZARD_STEPS)
	})

	it("returns live IEN review steps (plot panel for 1 or more documents)", () => {
		expect(wizardStepsForFlow(true, "live")).toEqual(IEN_REVIEW_LIVE_WIZARD_STEPS)
	})

	it("returns pre-signed IEN review steps", () => {
		expect(wizardStepsForFlow(true, "pre_signed")).toEqual(IEN_REVIEW_PRE_SIGNED_WIZARD_STEPS)
	})
})

describe("createInitialQuickSignState", () => {
	it("returns a fresh assign_signer wizard state", () => {
		const state = createInitialQuickSignState()
		expect(state.step).toBe("assign_signer")
		expect(state.projectId).toBeNull()
		expect(state.signingMode).toBe("live")
		expect(state.fixtureFailure).toBe("none")
		expect(state.ienFromReview).toBe(false)
	})
})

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

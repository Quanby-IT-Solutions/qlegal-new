import { describe, expect, it } from "vitest"

import {
	createInitialQuickSignState,
	IEN_REVIEW_MULTI_DOC_LIVE_WIZARD_STEPS,
	IEN_REVIEW_PRE_SIGNED_WIZARD_STEPS,
	IEN_REVIEW_WIZARD_STEPS,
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

	it("returns IEN review steps for live signing", () => {
		expect(wizardStepsForFlow(true, "live")).toEqual(IEN_REVIEW_WIZARD_STEPS)
	})

	it("returns pre-signed IEN review steps", () => {
		expect(wizardStepsForFlow(true, "pre_signed")).toEqual(IEN_REVIEW_PRE_SIGNED_WIZARD_STEPS)
	})

	it("returns multi-doc live IEN review steps without assign_signer", () => {
		expect(wizardStepsForFlow(true, "live", true)).toEqual(IEN_REVIEW_MULTI_DOC_LIVE_WIZARD_STEPS)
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

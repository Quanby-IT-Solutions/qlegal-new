import { describe, expect, it } from "vitest"

import { matchesPurposeTab, shouldShowPurposeTabs } from "./review-purpose-tabs"

const notarization = { appointmentPurpose: "notarization" as const }
const consultation = { appointmentPurpose: "consultation" as const }
/** Rows created before the field existed default to notarization. */
const legacy = { appointmentPurpose: null }

describe("the service filter on the uploads list", () => {
	it("separates the two services, and treats a missing purpose as notarization", () => {
		expect(matchesPurposeTab(consultation, "consultation")).toBe(true)
		expect(matchesPurposeTab(consultation, "notarization")).toBe(false)
		expect(matchesPurposeTab(notarization, "notarization")).toBe(true)
		expect(matchesPurposeTab(legacy, "notarization")).toBe(true)
		expect(matchesPurposeTab(legacy, "consultation")).toBe(false)
	})

	it("keeps everything under All", () => {
		for (const request of [notarization, consultation, legacy]) {
			expect(matchesPurposeTab(request, "all")).toBe(true)
		}
	})

	it("hides itself unless there is something to choose between", () => {
		const both = [notarization, consultation]
		expect(shouldShowPurposeTabs(both, { consultationsOnly: false })).toBe(true)

		// One kind of request, or a lawyer account whose list is consultations by definition:
		// a filter with one real option is furniture.
		expect(shouldShowPurposeTabs([notarization, legacy], { consultationsOnly: false })).toBe(false)
		expect(shouldShowPurposeTabs([consultation], { consultationsOnly: false })).toBe(false)
		expect(shouldShowPurposeTabs(both, { consultationsOnly: true })).toBe(false)
		expect(shouldShowPurposeTabs([], { consultationsOnly: false })).toBe(false)
	})
})

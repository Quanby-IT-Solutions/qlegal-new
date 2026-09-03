import { describe, expect, it } from "vitest"

import {
	mapHypervergeWorkflowFlagForUser,
	mapHypervergeWorkflowFlagsForUser,
} from "@/features/kyc/lib/map-hyperverge-workflow-flag-for-user"

describe("mapHypervergeWorkflowFlagForUser", () => {
	it("maps face match failures to plain language", () => {
		expect(
			mapHypervergeWorkflowFlagForUser(
				"Selfie Id Match Api: Face match failed with high confidence"
			)
		).toMatch(/selfie did not match the photo on your ID/i)
	})

	it("maps liveness failures", () => {
		expect(mapHypervergeWorkflowFlagForUser("Liveness: No live face detected")).toMatch(
			/physically present/i
		)
	})

	it("deduplicates mapped flags", () => {
		expect(
			mapHypervergeWorkflowFlagsForUser([
				"Face Match: Face match failed with high confidence",
				"Selfie Id Match Api: Face match failed with high confidence",
			])
		).toHaveLength(1)
	})
})

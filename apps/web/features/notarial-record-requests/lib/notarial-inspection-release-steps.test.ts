import { describe, expect, it } from "vitest"

import { enpReviewPanel, notarialNextStep } from "./notarial-review-steps"

/** RON-161: a reproduction made available for inspection runs the inspection fulfilment. */
describe("reproduction made available for inspection", () => {
	const review = { fee: null } as never

	it("shows the inspection fulfilment once scheduled", () => {
		expect(enpReviewPanel({ kind: "reproduction", status: "approved_scheduled", review })).toBe(
			"inspection_fulfilment"
		)
		expect(enpReviewPanel({ kind: "reproduction", status: "approved", review })).toBe(
			"reproduction_release"
		)
	})

	it("words the next step for scheduling and the scheduled inspection", () => {
		const fulfilment = {
			attendanceConfirmedAt: null,
			inspectionEntrySignedAt: null,
			releaseMode: "inspection" as const,
		}
		expect(notarialNextStep("reproduction", "approved", "enp", false, fulfilment)).toMatch(
			/Schedule the inspection/
		)
		expect(
			notarialNextStep("reproduction", "approved_scheduled", "principal", false, fulfilment)
		).toMatch(/Confirm your attendance/)
		expect(notarialNextStep("reproduction", "released", "principal", false, fulfilment)).toMatch(
			/inspection is complete/
		)
	})
})
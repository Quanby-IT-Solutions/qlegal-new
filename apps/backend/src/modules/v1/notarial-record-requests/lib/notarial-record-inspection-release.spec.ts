import {
	inspectionReleaseError,
	notarialActorAllowed,
	notarialNextStatus,
	notarialTransitionError,
} from "./notarial-record-workflow"

/** RON-161: "Made available for inspection" goes straight into inspection scheduling. */
describe("reproduction made available for inspection (RON-161)", () => {
	const rep = (status: string) => ({ kind: "reproduction" as const, status })

	it("schedules from approved into approved_scheduled", () => {
		expect(notarialTransitionError("scheduleInspectionRelease", rep("approved"))).toBeNull()
		expect(notarialNextStatus("scheduleInspectionRelease", rep("approved"))).toBe(
			"approved_scheduled"
		)
		expect(notarialTransitionError("scheduleInspectionRelease", rep("paid"))).not.toBeNull()
		expect(
			notarialTransitionError("scheduleInspectionRelease", {
				kind: "inspection",
				status: "approved",
			})
		).not.toBeNull()
	})

	it("requires a schedule for the inspection mode and keeps other modes on the plain release", () => {
		expect(inspectionReleaseError("releaseReproduction", "inspection")).toMatch(/Schedule/)
		expect(inspectionReleaseError("releaseReproduction", "electronic")).toBeNull()
		expect(inspectionReleaseError("releaseReproduction", "other")).toBeNull()
		expect(inspectionReleaseError("scheduleInspectionRelease", "inspection")).toBeNull()
		expect(inspectionReleaseError("scheduleInspectionRelease", "electronic")).not.toBeNull()
		expect(inspectionReleaseError("scheduleInspectionRelease", null)).not.toBeNull()
	})

	it("runs the inspection fulfilment on the reproduction", () => {
		for (const action of [
			"confirmAttendance",
			"rescheduleInspection",
			"markNoShow",
			"signInspectionEntry",
			"recordInspectionOutcome",
		] as const) {
			expect(notarialTransitionError(action, rep("approved_scheduled"))).toBeNull()
		}
		expect(notarialNextStatus("markNoShow", rep("approved_scheduled"))).toBe("no_show")
	})

	it("closes as released on the outcome, except Rescheduled", () => {
		expect(
			notarialNextStatus("recordInspectionOutcome", rep("approved_scheduled"), {
				outcome: "completed",
			})
		).toBe("released")
		expect(
			notarialNextStatus("recordInspectionOutcome", rep("approved_scheduled"), {
				outcome: "rescheduled",
			})
		).toBe("approved_scheduled")
		expect(
			notarialNextStatus(
				"recordInspectionOutcome",
				{ kind: "inspection", status: "approved_scheduled" },
				{ outcome: "completed" }
			)
		).toBe("completed")
	})

	it("lets the ENP Secretary schedule, never record the outcome", () => {
		expect(notarialActorAllowed("scheduleInspectionRelease", "secretary", true)).toBe(true)
		expect(notarialActorAllowed("scheduleInspectionRelease", "secretary", false)).toBe(false)
		expect(notarialActorAllowed("recordInspectionOutcome", "secretary", true)).toBe(false)
	})
})
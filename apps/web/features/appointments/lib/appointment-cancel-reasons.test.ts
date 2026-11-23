import { describe, expect, it } from "vitest"

import {
	CLIENT_CANCEL_REASON_OPTIONS,
	CLIENT_CANCEL_REASON_OTHER,
	CONFIRM_CANCEL_REASON_OPTIONS,
	confirmedScheduleConflictReason,
	resolveAppointmentCancelReason,
	resolveConfirmedCancellationReason,
	validConfirmedCancellationReason,
} from "./appointment-cancel-reasons"

describe("resolveAppointmentCancelReason", () => {
	it("returns the preset label for a known option", () => {
		expect(
			resolveAppointmentCancelReason("schedule_conflict", "", CLIENT_CANCEL_REASON_OPTIONS)
		).toBe("Schedule conflict")
	})

	it("requires custom text when Other is selected", () => {
		expect(
			resolveAppointmentCancelReason(CLIENT_CANCEL_REASON_OTHER, "  ", CLIENT_CANCEL_REASON_OPTIONS)
		).toBeNull()
		expect(
			resolveAppointmentCancelReason(
				CLIENT_CANCEL_REASON_OTHER,
				" Family emergency ",
				CLIENT_CANCEL_REASON_OPTIONS
			)
		).toBe("Family emergency")
	})

	it("returns null when nothing is selected", () => {
		expect(resolveAppointmentCancelReason("", "something", CLIENT_CANCEL_REASON_OPTIONS)).toBeNull()
	})
})

describe("request-detail confirmation reasons", () => {
	it("exposes client confirmation choices including Expensive", () => {
		expect(CONFIRM_CANCEL_REASON_OPTIONS.map(option => option.label)).toEqual([
			"Expensive",
			"Conflict of Time / Schedule",
			"Other",
		])
	})

	it("builds actor-specific confirmation copy", () => {
		expect(resolveConfirmedCancellationReason("schedule_conflict", "", "client")).toBe(
			confirmedScheduleConflictReason("client")
		)
		expect(resolveConfirmedCancellationReason("schedule_conflict", "", "enp")).toBe(
			"Schedule Conflict / Unavailable"
		)
		expect(validConfirmedCancellationReason("expensive", "Expensive", "client")).toBe(true)
		expect(validConfirmedCancellationReason("expensive", "Expensive", "enp")).toBe(false)
		expect(
			validConfirmedCancellationReason(
				"technical_issues",
				"Technical Issues",
				"enp"
			)
		).toBe(true)
		expect(validConfirmedCancellationReason("other", "", "client")).toBe(false)
	})
})

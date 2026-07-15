import { describe, expect, it } from "vitest"

import {
	CLIENT_CANCEL_REASON_OPTIONS,
	CLIENT_CANCEL_REASON_OTHER,
	resolveAppointmentCancelReason,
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

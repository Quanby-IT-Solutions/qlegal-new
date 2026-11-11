import { describe, expect, it } from "vitest"

import type { Appointment } from "@repo/contracts"

import {
	appointmentStatusDisplayLabel,
	isAppointmentRescheduledWaiting,
	STATUS_LABELS,
} from "./labels"

function appointment(
	overrides: Partial<Pick<Appointment, "status" | "rescheduledAt" | "canStart">>
): Pick<Appointment, "status" | "rescheduledAt" | "canStart"> {
	return {
		status: "confirmed",
		rescheduledAt: null,
		canStart: false,
		...overrides,
	}
}

describe("appointmentStatusDisplayLabel", () => {
	it("shows Rescheduled while confirmed after a reschedule before the start window", () => {
		const apt = appointment({
			status: "confirmed",
			rescheduledAt: "2026-11-11T10:00:00.000Z",
			canStart: false,
		})
		expect(isAppointmentRescheduledWaiting(apt)).toBe(true)
		expect(appointmentStatusDisplayLabel(apt)).toBe("Rescheduled")
	})

	it("returns Confirmed once the new start window opens", () => {
		const apt = appointment({
			status: "confirmed",
			rescheduledAt: "2026-11-11T10:00:00.000Z",
			canStart: true,
		})
		expect(isAppointmentRescheduledWaiting(apt)).toBe(false)
		expect(appointmentStatusDisplayLabel(apt)).toBe(STATUS_LABELS.confirmed)
	})

	it("returns In Session once the meeting is live again", () => {
		expect(
			appointmentStatusDisplayLabel(
				appointment({
					status: "in_session",
					rescheduledAt: "2026-11-11T10:00:00.000Z",
					canStart: false,
				})
			)
		).toBe(STATUS_LABELS.in_session)
	})

	it("keeps Confirmed when never rescheduled", () => {
		expect(
			appointmentStatusDisplayLabel(
				appointment({ status: "confirmed", rescheduledAt: null, canStart: false })
			)
		).toBe(STATUS_LABELS.confirmed)
	})
})

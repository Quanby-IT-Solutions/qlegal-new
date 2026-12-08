import { describe, expect, it } from "vitest"

import {
	appointmentCompletedDisplayLabel,
	COMPLETED_STATUS_LABEL,
	isAppointmentCompleted,
} from "./completed-status"

const base = {
	status: "ended" as const,
	appointmentPurpose: "notarization" as const,
	enbSigningStatus: "not_started" as const,
	rescheduledAt: null,
	canStart: false,
}

describe("isAppointmentCompleted", () => {
	it("stays Ended while the notarized document is not published", () => {
		expect(isAppointmentCompleted(base)).toBe(false)
		expect(isAppointmentCompleted(base, { notarizationComplete: false })).toBe(false)
	})

	it("is completed once the linked upload is notarization-complete", () => {
		expect(isAppointmentCompleted(base, { notarizationComplete: true })).toBe(true)
	})

	it("is completed once the notarial book is signed", () => {
		expect(isAppointmentCompleted({ ...base, enbSigningStatus: "completed" })).toBe(true)
	})

	it("treats an ended consultation as completed", () => {
		expect(isAppointmentCompleted({ ...base, appointmentPurpose: "consultation" })).toBe(true)
	})

	it("is never completed before the session ended", () => {
		for (const status of ["confirmed", "in_session", "cancelled", "pending"] as const) {
			expect(isAppointmentCompleted({ ...base, status }, { notarizationComplete: true })).toBe(
				false
			)
		}
	})
})

describe("appointmentCompletedDisplayLabel", () => {
	it("reads Completed for finished work and the booking status otherwise", () => {
		expect(appointmentCompletedDisplayLabel(base, { notarizationComplete: true })).toBe(
			COMPLETED_STATUS_LABEL
		)
		expect(appointmentCompletedDisplayLabel(base)).toBe("Ended")
		expect(appointmentCompletedDisplayLabel({ ...base, status: "confirmed" })).toBe("Confirmed")
	})
})

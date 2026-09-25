import {
	canEnpRescheduleRenAppointment,
	renRescheduleTargetAppointmentId,
} from "./can-enp-reschedule-ren"

describe("canEnpRescheduleRenAppointment", () => {
	it("allows confirmed and in_session REN notarization", () => {
		expect(
			canEnpRescheduleRenAppointment({
				sessionMode: "remote",
				status: "in_session",
				appointmentPurpose: "notarization",
			})
		).toBe(true)
		expect(
			canEnpRescheduleRenAppointment({
				sessionMode: "hybrid",
				status: "confirmed",
				appointmentPurpose: "notarization",
			})
		).toBe(true)
	})

	it("hides for consultation, in-person, and terminal statuses", () => {
		expect(
			canEnpRescheduleRenAppointment({
				sessionMode: "remote",
				status: "in_session",
				appointmentPurpose: "consultation",
			})
		).toBe(false)
		expect(
			canEnpRescheduleRenAppointment({
				sessionMode: "in_person",
				status: "confirmed",
				appointmentPurpose: "notarization",
			})
		).toBe(false)
		expect(
			canEnpRescheduleRenAppointment({
				sessionMode: "remote",
				status: "ended",
				appointmentPurpose: "notarization",
			})
		).toBe(false)
	})
})

describe("renRescheduleTargetAppointmentId", () => {
	it("uses parent id for child rows", () => {
		expect(
			renRescheduleTargetAppointmentId({
				id: "child-1",
				parentAppointmentId: "parent-1",
			})
		).toBe("parent-1")
		expect(
			renRescheduleTargetAppointmentId({
				id: "parent-1",
				parentAppointmentId: null,
			})
		).toBe("parent-1")
	})
})

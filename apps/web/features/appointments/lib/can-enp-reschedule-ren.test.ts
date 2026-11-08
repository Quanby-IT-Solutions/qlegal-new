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

	it("allows consultation on remote confirmed or in_session", () => {
		expect(
			canEnpRescheduleRenAppointment({
				sessionMode: "remote",
				status: "in_session",
				appointmentPurpose: "consultation",
			})
		).toBe(true)
		expect(
			canEnpRescheduleRenAppointment({
				sessionMode: "remote",
				status: "confirmed",
				appointmentPurpose: "consultation",
			})
		).toBe(true)
	})

	it("hides for in-person and terminal statuses", () => {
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

	it("hides when all documents are already signed", () => {
		expect(
			canEnpRescheduleRenAppointment(
				{
					sessionMode: "remote",
					status: "in_session",
					appointmentPurpose: "notarization",
				},
				{ allDocumentsSigned: true }
			)
		).toBe(false)
		expect(
			canEnpRescheduleRenAppointment(
				{
					sessionMode: "remote",
					status: "in_session",
					appointmentPurpose: "notarization",
				},
				{ allDocumentsSigned: false }
			)
		).toBe(true)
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

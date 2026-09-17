import { sessionUsesVideoMeeting, type Appointment } from "@repo/contracts"

/** ENP list/detail: show Reschedule for live or confirmed REN notarization meetings. */
export function canEnpRescheduleRenAppointment(
	appointment: Pick<Appointment, "sessionMode" | "status" | "appointmentPurpose">
): boolean {
	if ((appointment.appointmentPurpose ?? "notarization") === "consultation") return false
	if (!sessionUsesVideoMeeting(appointment.sessionMode)) return false
	return appointment.status === "confirmed" || appointment.status === "in_session"
}

/** Parent id for API reschedule (split child rows still edit the parent). */
export function renRescheduleTargetAppointmentId(
	appointment: Pick<Appointment, "id" | "parentAppointmentId">
): string {
	return appointment.parentAppointmentId?.trim() || appointment.id
}

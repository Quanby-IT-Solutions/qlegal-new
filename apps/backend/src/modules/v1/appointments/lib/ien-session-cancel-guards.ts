/** Appointment statuses that must not keep an IEN / QuickSign session resumable. */
export function isAppointmentTerminalForIenResume(
	status: string | null | undefined
): boolean {
	return status === "cancelled" || status === "declined"
}

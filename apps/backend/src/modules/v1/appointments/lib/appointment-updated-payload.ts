/** Who caused an appointment to be cancelled, as sent on `appointments:updated`. */
export type AppointmentCancelledBy = "client" | "enp" | "system"

export type AppointmentUpdatedPayload = {
	appointmentId: string
	status: string
	/** Present only when status is "cancelled". */
	cancelledBy?: AppointmentCancelledBy
}

/**
 * Payload for the `appointments:updated` socket event. A cancelled status always carries
 * `cancelledBy`; a cancelled row with no recorded actor (legacy data, automatic closes)
 * reports "system". Other statuses never carry the field.
 */
export function buildAppointmentUpdatedPayload(args: {
	appointmentId: string
	status: string
	cancelledBy?: "client" | "enp" | "system" | null
}): AppointmentUpdatedPayload {
	if (args.status !== "cancelled") {
		return { appointmentId: args.appointmentId, status: args.status }
	}
	return {
		appointmentId: args.appointmentId,
		status: args.status,
		cancelledBy: args.cancelledBy ?? "system",
	}
}

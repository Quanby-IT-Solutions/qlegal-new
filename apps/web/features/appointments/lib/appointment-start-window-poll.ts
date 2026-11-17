/**
 * `canStart` is computed at request time from the schedule lead window.
 * No `appointments:updated` event fires when that window opens, so a
 * socket-connected client list/detail query would stay stale until a
 * manual refresh unless we keep polling while confirmed + !canStart.
 */
export const APPOINTMENT_START_WINDOW_POLL_MS = 12_000

export type AppointmentStartWindowFields = {
	status: string
	canStart: boolean
}

export function appointmentNeedsStartWindowPoll(
	appointment: AppointmentStartWindowFields | null | undefined
): boolean {
	return appointment?.status === "confirmed" && appointment.canStart !== true
}

export function appointmentListNeedsStartWindowPoll(
	items: readonly AppointmentStartWindowFields[] | null | undefined
): boolean {
	return Boolean(items?.some(appointmentNeedsStartWindowPoll))
}

export function appointmentStartWindowRefetchInterval(
	needsPoll: boolean,
	socketConnected: boolean,
	pollMs: number = APPOINTMENT_START_WINDOW_POLL_MS
): number | false {
	if (needsPoll) return pollMs
	if (socketConnected) return false
	return pollMs
}

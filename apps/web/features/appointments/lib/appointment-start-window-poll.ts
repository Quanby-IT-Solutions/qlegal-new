import { TLPE_UNPAID_LIST_POLL_MS } from "@/core/lib/tlpe-payment-poll"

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

/** The appointment list already polls `quote_sent`; detail must do the same. */
export function appointmentNeedsPaymentPoll(
	appointment: { status: string } | null | undefined
): boolean {
	return appointment?.status === "quote_sent"
}

/**
 * Poll while the ENP is waiting for the client to pay a quote (payment may
 * arrive without a reliable `appointments:updated` to the ENP), and also
 * while waiting for the start window / a disconnected socket.
 */
export function appointmentDetailRefetchInterval(
	appointment: AppointmentStartWindowFields | { status: string } | null | undefined,
	socketConnected: boolean
): number | false {
	if (appointmentNeedsPaymentPoll(appointment)) return TLPE_UNPAID_LIST_POLL_MS
	return appointmentStartWindowRefetchInterval(
		appointmentNeedsStartWindowPoll(appointment as AppointmentStartWindowFields | null | undefined),
		socketConnected
	)
}

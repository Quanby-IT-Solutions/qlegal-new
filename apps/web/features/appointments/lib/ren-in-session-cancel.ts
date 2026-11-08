import type { Appointment } from "@repo/contracts"

/** Live REN/hybrid meetings may be cancelled with a remarked reason (not only no-show). */
export function isRenLikeSessionMode(
	sessionMode: Appointment["sessionMode"] | null | undefined
): boolean {
	return sessionMode === "remote" || sessionMode === "hybrid"
}

export function canCancelRenInSessionAppointment(
	appointment: Pick<Appointment, "status" | "sessionMode"> | null | undefined
): boolean {
	if (!appointment) return false
	return appointment.status === "in_session" && isRenLikeSessionMode(appointment.sessionMode)
}

/** Shown when cancelling an ongoing REN/hybrid session. */
export const REN_IN_SESSION_CANCEL_FEE_NOTICE =
	"Platform fees are not refundable when an ongoing session is cancelled. You may schedule or reschedule a new session with your ENP."

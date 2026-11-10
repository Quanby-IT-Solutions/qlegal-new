import type { Appointment } from "@repo/contracts"

import { notarizationCompleteBlocksCancel } from "./meeting-client-no-show"

/** Live REN/hybrid meetings may be cancelled with a remarked reason (not only no-show). */
export function isRenLikeSessionMode(
	sessionMode: Appointment["sessionMode"] | null | undefined
): boolean {
	return sessionMode === "remote" || sessionMode === "hybrid"
}

export function canCancelRenInSessionAppointment(
	appointment:
		| Pick<Appointment, "status" | "sessionMode" | "appointmentPurpose" | "enbSigningStatus">
		| null
		| undefined
): boolean {
	if (!appointment) return false
	if (appointment.status !== "in_session" || !isRenLikeSessionMode(appointment.sessionMode)) {
		return false
	}
	if (
		notarizationCompleteBlocksCancel({
			appointmentPurpose: appointment.appointmentPurpose,
			enbSigningStatus: appointment.enbSigningStatus,
		})
	) {
		return false
	}
	return true
}

/** Shown when cancelling an ongoing REN/hybrid session. */
export const REN_IN_SESSION_CANCEL_FEE_NOTICE =
	"After payment, whether or not the session has started, the platform fee and EDST are non-refundable. That includes leaving after an outage in the middle of a session. Any reschedule, refund, or no refund of the notarial act fee or consultation fee is between you and the ENP or lawyer. The platform does not decide or issue that refund. You may schedule or reschedule a new session with your ENP."

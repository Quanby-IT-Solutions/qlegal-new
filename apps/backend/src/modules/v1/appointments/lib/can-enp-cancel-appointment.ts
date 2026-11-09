import type { appointments } from "@repo/db/schema"

type AppointmentStatus = (typeof appointments.$inferSelect)["status"]
type EnbSigningStatus = (typeof appointments.$inferSelect)["enbSigningStatus"]
type AppointmentPurpose = (typeof appointments.$inferSelect)["appointmentPurpose"]

const ENP_CANCELLABLE: AppointmentStatus[] = ["pending", "quote_sent", "confirmed", "in_session"]

export const NOTARIZATION_COMPLETE_CANCEL_BLOCKED_REASON =
	"This notarization is already complete. End the session instead of cancelling."

/** Notarization appointments whose ENB book is done must not stay cancellable. */
export function notarizationCompleteBlocksCancel(input: {
	appointmentPurpose?: AppointmentPurpose | string | null
	enbSigningStatus?: EnbSigningStatus | string | null
}): boolean {
	if ((input.appointmentPurpose ?? "notarization") === "consultation") return false
	return input.enbSigningStatus === "completed"
}

export function canEnpCancelAppointment(status: AppointmentStatus): boolean {
	return ENP_CANCELLABLE.includes(status)
}

export function enpCancelBlockedReason(
	status: AppointmentStatus,
	_settlementStatus: "pending" | "settled" | "cancelled" | "not_applicable" | null | undefined,
	opts?: {
		appointmentPurpose?: AppointmentPurpose | string | null
		enbSigningStatus?: EnbSigningStatus | string | null
	}
): string | null {
	if (!canEnpCancelAppointment(status)) {
		return "Only pending, quote-sent, confirmed, or in-session appointments can be cancelled"
	}
	if (notarizationCompleteBlocksCancel(opts ?? {})) {
		return NOTARIZATION_COMPLETE_CANCEL_BLOCKED_REASON
	}
	return null
}

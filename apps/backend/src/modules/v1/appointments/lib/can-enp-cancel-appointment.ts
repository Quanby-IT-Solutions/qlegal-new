import type { appointments } from "@repo/db/schema"

type AppointmentStatus = (typeof appointments.$inferSelect)["status"]

const ENP_CANCELLABLE: AppointmentStatus[] = ["pending", "quote_sent", "confirmed", "in_session"]

export function canEnpCancelAppointment(status: AppointmentStatus): boolean {
	return ENP_CANCELLABLE.includes(status)
}

export function enpCancelBlockedReason(
	status: AppointmentStatus,
	_settlementStatus: "pending" | "settled" | "cancelled" | "not_applicable" | null | undefined
): string | null {
	if (!canEnpCancelAppointment(status)) {
		return "Only pending, quote-sent, confirmed, or in-session appointments can be cancelled"
	}
	return null
}

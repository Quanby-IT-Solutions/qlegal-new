import type { appointments } from "@repo/db/schema"

type AppointmentStatus = (typeof appointments.$inferSelect)["status"]

const ENP_CANCELLABLE: AppointmentStatus[] = ["pending", "quote_sent", "confirmed"]

export function canEnpCancelAppointment(status: AppointmentStatus): boolean {
	return ENP_CANCELLABLE.includes(status)
}

export function enpCancelBlockedReason(
	status: AppointmentStatus,
	settlementStatus: "pending" | "settled" | "cancelled" | "not_applicable" | null | undefined
): string | null {
	if (!canEnpCancelAppointment(status)) {
		return "Only pending, quote-sent, or confirmed appointments can be cancelled"
	}
	if (settlementStatus === "settled") {
		return "Cannot cancel after payment funds have been released (T+3 settlement complete)"
	}
	return null
}

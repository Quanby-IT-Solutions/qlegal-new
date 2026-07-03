import type { Appointment } from "@repo/contracts"

/** Client may cancel before the notary starts the session. */
export function canClientCancelAppointment(status: Appointment["status"]): boolean {
	return status === "pending" || status === "quote_sent" || status === "confirmed"
}

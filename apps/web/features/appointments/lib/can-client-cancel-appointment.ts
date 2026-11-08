import type { Appointment } from "@repo/contracts"

/** Client may cancel before the notary starts, or mid-session for REN/hybrid. */
export function canClientCancelAppointment(
	status: Appointment["status"],
	sessionMode?: Appointment["sessionMode"] | null
): boolean {
	if (status === "pending" || status === "quote_sent" || status === "confirmed") return true
	if (status === "in_session" && (sessionMode === "remote" || sessionMode === "hybrid")) {
		return true
	}
	return false
}

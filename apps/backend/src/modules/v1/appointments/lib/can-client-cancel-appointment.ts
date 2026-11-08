type AppointmentStatus =
	| "pending"
	| "quote_sent"
	| "confirmed"
	| "in_session"
	| "ended"
	| "declined"
	| "cancelled"

type SessionMode = "remote" | "in_person" | "hybrid" | null | undefined

/** Client may cancel before the notary starts, or mid-session for REN/hybrid. */
export function canClientCancelAppointment(
	status: AppointmentStatus,
	sessionMode?: SessionMode
): boolean {
	if (status === "pending" || status === "quote_sent" || status === "confirmed") return true
	if (status === "in_session" && (sessionMode === "remote" || sessionMode === "hybrid")) {
		return true
	}
	return false
}

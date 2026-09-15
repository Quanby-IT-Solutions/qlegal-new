/** Client may cancel before the notary starts the session. */
export function canClientCancelAppointment(
	status: "pending" | "quote_sent" | "confirmed" | "in_session" | "ended" | "declined" | "cancelled"
): boolean {
	return status === "pending" || status === "quote_sent" || status === "confirmed"
}

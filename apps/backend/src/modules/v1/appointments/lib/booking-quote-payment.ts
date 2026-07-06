type AppointmentSessionMode = "remote" | "in_person" | "hybrid"

/** Remote and hybrid bookings require online payment before confirmation. */
export function bookingQuoteRequiresOnlinePayment(sessionMode: AppointmentSessionMode): boolean {
	return sessionMode === "remote" || sessionMode === "hybrid"
}

export function bookingQuoteCashAllowed(sessionMode: AppointmentSessionMode): boolean {
	return sessionMode === "in_person"
}

/** REN in-session meeting fees may use dev payment skip; IEN (in-person) may not. */
export function renMeetingSessionDevSimulateAllowed(sessionMode: AppointmentSessionMode): boolean {
	return bookingQuoteRequiresOnlinePayment(sessionMode)
}

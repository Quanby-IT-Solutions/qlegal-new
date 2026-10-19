type AppointmentSessionMode = "remote" | "in_person" | "hybrid"

/** Remote and hybrid bookings must be paid online (e-invoice) before confirmation. */
export function bookingQuoteRequiresOnlinePayment(sessionMode: AppointmentSessionMode): boolean {
	return sessionMode === "remote" || sessionMode === "hybrid"
}

export function bookingQuoteCashAllowed(sessionMode: AppointmentSessionMode): boolean {
	return sessionMode === "in_person"
}

/** REN session fees (booking quote + in-meeting) may use dev payment skip; IEN (in-person) may not. */
export function renMeetingSessionDevSimulateAllowed(sessionMode: AppointmentSessionMode): boolean {
	return bookingQuoteRequiresOnlinePayment(sessionMode)
}

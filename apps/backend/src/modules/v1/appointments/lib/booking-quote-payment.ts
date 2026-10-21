type AppointmentSessionMode = "remote" | "in_person" | "hybrid"

/** Remote and hybrid bookings must be paid online (e-invoice) before confirmation. */
export function bookingQuoteRequiresOnlinePayment(sessionMode: AppointmentSessionMode): boolean {
	return sessionMode === "remote" || sessionMode === "hybrid"
}

export function bookingQuoteCashAllowed(
	sessionMode: AppointmentSessionMode,
	quotePaymentChannel?: string | null
): boolean {
	if (sessionMode === "in_person") return true
	return sessionMode === "remote" && quotePaymentChannel === "cash"
}

/** REN session fees (booking quote + in-meeting) may use dev payment skip; IEN (in-person) may not. */
export function renMeetingSessionDevSimulateAllowed(sessionMode: AppointmentSessionMode): boolean {
	return bookingQuoteRequiresOnlinePayment(sessionMode)
}

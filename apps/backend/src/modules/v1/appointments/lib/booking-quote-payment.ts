type AppointmentSessionMode = "remote" | "in_person" | "hybrid"

/** Remote and hybrid bookings require wallet payment before confirmation. */
export function bookingQuoteRequiresWalletPayment(sessionMode: AppointmentSessionMode): boolean {
	return sessionMode === "remote" || sessionMode === "hybrid"
}

/** @deprecated Use bookingQuoteRequiresWalletPayment */
export const bookingQuoteRequiresOnlinePayment = bookingQuoteRequiresWalletPayment

export function bookingQuoteCashAllowed(sessionMode: AppointmentSessionMode): boolean {
	return sessionMode === "in_person"
}

/** REN session fees (booking quote + in-meeting) may use dev payment skip; IEN (in-person) may not. */
export function renMeetingSessionDevSimulateAllowed(sessionMode: AppointmentSessionMode): boolean {
	return bookingQuoteRequiresWalletPayment(sessionMode)
}

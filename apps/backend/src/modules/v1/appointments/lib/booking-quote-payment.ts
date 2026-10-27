type AppointmentSessionMode = "remote" | "in_person" | "hybrid"
type BookingPaymentMethod = "cash" | "online" | "billed" | null | undefined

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

/** Cash settles in person; billing arrangement is paid outside the platform. */
export function bookingSettlesOutsidePlatform(bookingPaymentMethod: BookingPaymentMethod): boolean {
	return bookingPaymentMethod === "cash" || bookingPaymentMethod === "billed"
}

/**
 * Whether starting a meeting requires wallet/card coverage for session fees.
 * Billing-arrangement (billed) one-transaction quotes keep positive book fees but are ₱0 on-platform.
 */
export function meetingStartRequiresOnlinePaymentCoverage(opts: {
	notarialFeePhp: number
	outstandingPhp: number
	bookingPaymentMethod: BookingPaymentMethod
	sessionMode: AppointmentSessionMode
}): boolean {
	if (opts.notarialFeePhp <= 0 && opts.outstandingPhp <= 0) return false
	if (bookingSettlesOutsidePlatform(opts.bookingPaymentMethod)) return false
	return (
		opts.bookingPaymentMethod === "online" ||
		bookingQuoteRequiresOnlinePayment(opts.sessionMode)
	)
}

/** REN session fees (booking quote + in-meeting) may use dev payment skip; IEN (in-person) may not. */
export function renMeetingSessionDevSimulateAllowed(sessionMode: AppointmentSessionMode): boolean {
	return bookingQuoteRequiresOnlinePayment(sessionMode)
}

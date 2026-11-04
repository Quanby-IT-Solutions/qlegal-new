type AppointmentSessionMode = "remote" | "in_person" | "hybrid"
type BookingPaymentMethod = "cash" | "online" | "billed" | "waived" | null | undefined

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

/**
 * Cash settles in person; billing arrangement is paid outside the platform;
 * waived = accepted ₱0 / pro bono quote (locks fees so they cannot be rewritten mid-session).
 */
export function bookingSettlesOutsidePlatform(bookingPaymentMethod: BookingPaymentMethod): boolean {
	return (
		bookingPaymentMethod === "cash" ||
		bookingPaymentMethod === "billed" ||
		bookingPaymentMethod === "waived"
	)
}

/**
 * Base on-platform amount due before REN extension overlays.
 * Billing-arrangement (`billed`) and waived quotes keep book fees but charge ₱0 on the platform.
 */
export function meetingOnPlatformAmountDuePhp(opts: {
	bookingPaymentMethod?: BookingPaymentMethod
	chargePhp: number
}): number {
	if (opts.bookingPaymentMethod === "billed" || opts.bookingPaymentMethod === "waived") return 0
	return Math.max(0, Math.floor(opts.chargePhp))
}

/**
 * Whether the base session fee is already settled for meeting payment status
 * (before REN extension overlays). Cash receipts complete when the session ends.
 * Client wallet credit does not settle AltPayNet / online quotes — only a succeeded
 * payment intent (or cash / billed / waived) does.
 */
export function meetingBaseFeeSettledAsPaid(opts: {
	bookingPaymentMethod?: BookingPaymentMethod
	appointmentStatus?: string | null
	required: boolean
	amountDuePhp: number
	/** @deprecated Ignored; wallet credit no longer settles quotes. Kept for call-site compat. */
	tokenCreditAppliedPhp?: number
	intentSucceeded: boolean
}): boolean {
	if (opts.bookingPaymentMethod === "billed" || opts.bookingPaymentMethod === "waived") return true
	const cashReceiptReady =
		opts.bookingPaymentMethod === "cash" && opts.appointmentStatus === "ended" && opts.required
	return cashReceiptReady || !opts.required || opts.intentSucceeded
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
		opts.bookingPaymentMethod === "online" || bookingQuoteRequiresOnlinePayment(opts.sessionMode)
	)
}

/** REN session fees (booking quote + in-meeting) may use dev payment skip; IEN (in-person) may not. */
export function renMeetingSessionDevSimulateAllowed(sessionMode: AppointmentSessionMode): boolean {
	return bookingQuoteRequiresOnlinePayment(sessionMode)
}

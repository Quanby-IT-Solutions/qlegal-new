type AppointmentSessionMode = "remote" | "in_person" | "hybrid"

/** Remote and hybrid bookings must be paid online (e-invoice) before confirmation. */
export function bookingQuoteRequiresOnlinePayment(sessionMode: AppointmentSessionMode): boolean {
	return sessionMode === "remote" || sessionMode === "hybrid"
}

export function bookingQuoteCashAllowed(sessionMode: AppointmentSessionMode): boolean {
	return sessionMode === "in_person"
}

/**
 * A billing-arrangement quote must be accepted as `billed`, and `billed` is only valid on one.
 * Returns `"billed"` to take the billed path, `null` to fall through to the paid paths, or an
 * error message for a mismatch.
 */
export function resolveBilledQuoteAcceptance(
	quotePaymentChannel: string | null | undefined,
	paymentMethod: string | null | undefined
): "billed" | null | { error: string } {
	const isBilledChannel = quotePaymentChannel === "billing_arrangement"
	if (!isBilledChannel && paymentMethod !== "billed") return null
	if (!isBilledChannel) return { error: "This quote is not billed to a billing account" }
	if (paymentMethod !== "billed") {
		return { error: "This quote is billed to your billing account. Accept it as billed." }
	}
	return "billed"
}

/** REN session fees (booking quote + in-meeting) may use dev payment skip; IEN (in-person) may not. */
export function renMeetingSessionDevSimulateAllowed(sessionMode: AppointmentSessionMode): boolean {
	return bookingQuoteRequiresOnlinePayment(sessionMode)
}

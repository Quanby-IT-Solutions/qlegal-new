/**
 * After the client pays a document-review quote, the linked review can flip to
 * `approved` (the review detail query already polls while `quote_sent`) before
 * the appointment query leaves `quote_sent`. The ENP waiting screen must follow
 * that review so eDST + Open IEN appear without a full reload.
 */
export function linkedReviewShowsQuotePaid(
	review:
		| {
				status?: string | null
				approvedPath?: string | null
		  }
		| null
		| undefined
): boolean {
	if (review?.status !== "approved") return false
	return review.approvedPath === "quicksign" || review.approvedPath === "meeting"
}

export function appointmentWaitingForQuotePayment(
	appointment: { status: string } | null | undefined,
	review?: Parameters<typeof linkedReviewShowsQuotePaid>[0]
): boolean {
	if (appointment?.status !== "quote_sent") return false
	return !linkedReviewShowsQuotePaid(review)
}

/** Status used for ENP badges, next-step, eDST, and Open IEN while the appointment cache lags. */
export function appointmentUiStatusAfterQuotePayment<T extends string>(
	appointmentStatus: T,
	review?: Parameters<typeof linkedReviewShowsQuotePaid>[0]
): T | "confirmed" {
	if (appointmentStatus === "quote_sent" && linkedReviewShowsQuotePaid(review)) {
		return "confirmed"
	}
	return appointmentStatus
}

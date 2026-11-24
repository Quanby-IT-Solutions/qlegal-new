/** Query param that selects one document review on the Appointments page. */
export const APPOINTMENT_REVIEW_PARAM = "review"

export function appointmentReviewHref(reviewRequestId: string): string {
	const id = reviewRequestId.trim()
	return `/appointments?${APPOINTMENT_REVIEW_PARAM}=${encodeURIComponent(id)}`
}

export function appointmentReviewIdFrom(
	searchParams: { get(name: string): string | null } | null | undefined
): string | null {
	const raw = searchParams?.get(APPOINTMENT_REVIEW_PARAM)?.trim()
	return raw ? raw : null
}

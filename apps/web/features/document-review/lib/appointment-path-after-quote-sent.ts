/**
 * After the ENP sends a quote, session prep (signers, invites, schedules) lives on the
 * appointment — not the upload/review detail page.
 */
export function appointmentPathAfterQuoteSent(
	quoteAppointmentId: string | null | undefined
): `/appointments/${string}` | null {
	const id = quoteAppointmentId?.trim()
	return id ? `/appointments/${id}` : null
}

/** Consultation REN meetings: mutual upload (ENP + booking client); notarization keeps principal one-shot when empty. */
export function canUploadMeetingDocuments(input: {
	isConsultation: boolean
	isEnp: boolean
	isClient: boolean
	isGuestParticipant: boolean
	documentCount: number
}): boolean {
	if (input.isConsultation) {
		return input.isEnp || (input.isClient && !input.isGuestParticipant)
	}
	return (
		input.isEnp ||
		(input.isClient && !input.isGuestParticipant && input.documentCount === 0)
	)
}

/** Consultation: ENP may end anytime (no ENB / complete-notarization gate). */
export function isConsultationEndSessionBlocked(input: {
	isConsultation: boolean
	enbSigningBlocked: boolean
}): boolean {
	if (input.isConsultation) return false
	return input.enbSigningBlocked
}

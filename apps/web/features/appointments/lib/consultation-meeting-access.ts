/**
 * In-meeting uploads are consultation-only (ENP + booking client).
 * Notarization/REN sessions use documents attached at booking — no live uploads.
 */
export function canUploadMeetingDocuments(input: {
	isConsultation: boolean
	isEnp: boolean
	isClient: boolean
	isGuestParticipant: boolean
}): boolean {
	if (!input.isConsultation) return false
	return input.isEnp || (input.isClient && !input.isGuestParticipant)
}

/** Consultation: ENP may end anytime (no ENB / complete-notarization gate). */
export function isConsultationEndSessionBlocked(input: {
	isConsultation: boolean
	enbSigningBlocked: boolean
}): boolean {
	if (input.isConsultation) return false
	return input.enbSigningBlocked
}

/** Post-meeting “What happens next” copy + CTAs for ENP session-ended panel. */
export function sessionEndedPanelContent(isConsultation: boolean): {
	nextSteps: readonly string[]
	showNotarialBookCta: boolean
} {
	if (isConsultation) {
		return {
			nextSteps: [
				"This consultation session is complete.",
				"Receipt and session details stay available on the appointment.",
				"You can review this completed session from your appointments.",
			],
			showNotarialBookCta: false,
		}
	}
	return {
		nextSteps: [
			"Completed notarial acts are recorded in signing order.",
			"Fully signed instruments and available notarized PDFs are added to your notarial registry.",
			"You can review this completed session from your appointments.",
		],
		showNotarialBookCta: true,
	}
}

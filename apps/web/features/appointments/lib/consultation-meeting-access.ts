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
	return input.isEnp || (input.isClient && !input.isGuestParticipant && input.documentCount === 0)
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

/** Post-meeting “What happens next” copy + CTAs for the principal after the ENP ends the session. */
export function principalSessionEndedPanelContent(isConsultation: boolean): {
	nextSteps: readonly string[]
	showNotarizedCta: boolean
} {
	if (isConsultation) {
		return {
			nextSteps: [
				"This consultation session is complete.",
				"Receipt and session details stay available on the appointment.",
				"You can review this completed session from your appointments.",
			],
			showNotarizedCta: false,
		}
	}
	return {
		nextSteps: [
			"Your notary records the completed notarial acts in their notarial book.",
			"Your notarized documents appear under Notarized and are sent to your email once available.",
			"You can review this completed session from your appointments.",
		],
		showNotarizedCta: true,
	}
}

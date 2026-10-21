type ReviewerConfirmationLine = {
	fileObjectId: string
	documentTypeConfirmed?: boolean
	signingStatusConfirmed?: boolean
}

type ReviewerQuoteConfirmationInput = {
	lineItems: ReviewerConfirmationLine[]
	clientTimeDecision?: "accept_client_time" | "propose_another_time" | "no_client_time"
	reviewerProposedSlot?: string
	/** Consultation quotes have no signing status to confirm. */
	appointmentPurpose?: string | null
}

/**
 * Shared backend guard for ENP and secretary quote submissions.
 * The UI can reset checkboxes, but this boundary is the source of truth.
 */
export function validateReviewerQuoteConfirmations(input: ReviewerQuoteConfirmationInput): void {
	const isConsultation = input.appointmentPurpose === "consultation"
	if (
		input.lineItems.some(
			line =>
				line.documentTypeConfirmed !== true ||
				(!isConsultation && line.signingStatusConfirmed !== true)
		)
	) {
		throw new Error(
			isConsultation
				? "Confirm the document type for every document"
				: "Confirm the document type and signing status for every document"
		)
	}

	if (input.clientTimeDecision !== "propose_another_time") return

	const proposed = input.reviewerProposedSlot ? Date.parse(input.reviewerProposedSlot) : Number.NaN
	if (!Number.isFinite(proposed) || proposed <= Date.now()) {
		throw new Error("Provide another future time")
	}
}

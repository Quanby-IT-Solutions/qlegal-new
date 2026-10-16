export interface ReviewerConfirmationDraft {
	documentTypeConfirmed: boolean
	signingStatusConfirmed: boolean
}

export function resetReviewerConfirmations(
	draft: ReviewerConfirmationDraft,
	changes: { documentTypeChanged?: boolean; signingModeChanged?: boolean }
): ReviewerConfirmationDraft {
	return {
		documentTypeConfirmed: changes.documentTypeChanged ? false : draft.documentTypeConfirmed,
		signingStatusConfirmed:
			changes.documentTypeChanged || changes.signingModeChanged
				? false
				: draft.signingStatusConfirmed,
	}
}

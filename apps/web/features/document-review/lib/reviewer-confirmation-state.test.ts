import {
	resetReviewerConfirmations,
	type ReviewerConfirmationDraft,
} from "./reviewer-confirmation-state"

describe("resetReviewerConfirmations", () => {
	const confirmed: ReviewerConfirmationDraft = {
		documentTypeConfirmed: true,
		signingStatusConfirmed: true,
	}

	it("clears both confirmations when the document type changes", () => {
		expect(resetReviewerConfirmations(confirmed, { documentTypeChanged: true })).toEqual({
			documentTypeConfirmed: false,
			signingStatusConfirmed: false,
		})
	})

	it("clears only signing status confirmation when signing mode changes", () => {
		expect(resetReviewerConfirmations(confirmed, { signingModeChanged: true })).toEqual({
			documentTypeConfirmed: true,
			signingStatusConfirmed: false,
		})
	})
})

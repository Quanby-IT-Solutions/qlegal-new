import { validateReviewerQuoteConfirmations } from "./reviewer-confirmations"

describe("validateReviewerQuoteConfirmations", () => {
	it("requires both confirmations for every quoted document", () => {
		expect(() =>
			validateReviewerQuoteConfirmations({
				lineItems: [
					{
						fileObjectId: "file-1",
						documentTypeConfirmed: false,
						signingStatusConfirmed: false,
					},
				],
				clientTimeDecision: "no_client_time",
			})
		).toThrow("Confirm the document type and signing status for every document")
	})

	it("requires a future counterproposal when rejecting a client time", () => {
		expect(() =>
			validateReviewerQuoteConfirmations({
				lineItems: [],
				clientTimeDecision: "propose_another_time",
			})
		).toThrow("Provide another future time")
	})

	it("allows an accepted client time or no client time", () => {
		expect(() =>
			validateReviewerQuoteConfirmations({
				lineItems: [],
				clientTimeDecision: "accept_client_time",
			})
		).not.toThrow()
		expect(() =>
			validateReviewerQuoteConfirmations({
				lineItems: [],
				clientTimeDecision: "no_client_time",
			})
		).not.toThrow()
	})
})

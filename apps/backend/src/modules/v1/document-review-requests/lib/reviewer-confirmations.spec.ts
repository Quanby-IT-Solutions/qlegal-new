import { validateReviewerQuoteConfirmations } from "./reviewer-confirmations"

describe("validateReviewerQuoteConfirmations", () => {
	it("requires both confirmations for every quoted notarization document", () => {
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
		expect(() =>
			validateReviewerQuoteConfirmations({
				lineItems: [
					{
						fileObjectId: "file-1",
						documentTypeConfirmed: true,
						signingStatusConfirmed: false,
					},
				],
				appointmentPurpose: "notarization",
			})
		).toThrow("Confirm the document type and signing status for every document")
	})

	it("requires document type confirmation and not signing status for a consultation", () => {
		expect(() =>
			validateReviewerQuoteConfirmations({
				lineItems: [
					{
						fileObjectId: "file-1",
						documentTypeConfirmed: false,
						signingStatusConfirmed: false,
					},
				],
				appointmentPurpose: "consultation",
			})
		).toThrow("Confirm the document type for every document")
		expect(() =>
			validateReviewerQuoteConfirmations({
				lineItems: [
					{
						fileObjectId: "file-1",
						documentTypeConfirmed: true,
						signingStatusConfirmed: false,
					},
				],
				appointmentPurpose: "consultation",
			})
		).not.toThrow()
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

import { describe, expect, it } from "vitest"

import { CreateDocumentReviewRequestSchema } from "./document-review-requests.schema.js"

const consultation = {
	title: "Legal advice",
	appointmentPurpose: "consultation" as const,
	sessionMode: "remote" as const,
	documents: [],
	proposedSlots: [new Date(Date.now() + 86_400_000).toISOString()],
	durationMinutes: 30,
	documentTypeIds: [],
}

/**
 * The disclaimer is a condition of the request, not a screen in front of it.
 *
 * A client is told the platform is not their lawyer before they book. If that only holds in
 * the browser, it holds for as long as someone does not call the API directly — and for no
 * longer than the next time the form is refactored.
 */
describe("accepting the Online Consultation Disclaimer", () => {
	it("is required to request a consultation", () => {
		const refused = CreateDocumentReviewRequestSchema.safeParse(consultation)

		expect(refused.success).toBe(false)
		expect(JSON.stringify(refused.error?.issues)).toContain("disclaimerAccepted")

		const unticked = CreateDocumentReviewRequestSchema.safeParse({
			...consultation,
			disclaimerAccepted: false,
		})
		expect(unticked.success).toBe(false)
	})

	it("lets a consultation through once accepted", () => {
		const accepted = CreateDocumentReviewRequestSchema.safeParse({
			...consultation,
			disclaimerAccepted: true,
		})

		expect(accepted.success).toBe(true)
	})

	it("asks nothing of a notarization, which has no such disclaimer", () => {
		const notarization = CreateDocumentReviewRequestSchema.safeParse({
			title: "Affidavit",
			appointmentPurpose: "notarization",
			sessionMode: "remote",
			documentTypeIds: [],
			documents: [{ fileObjectId: "file_1", displayName: "affidavit.pdf" }],
			proposedSlots: [],
		})

		expect(notarization.success).toBe(true)
	})
})

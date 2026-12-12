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
 * The Book Consultation form no longer shows the Online Consultation Disclaimer, so the API
 * must not demand it. Older clients may still send `disclaimerAccepted`; it is ignored.
 */
describe("the retired Online Consultation Disclaimer", () => {
	it("is not required to request a consultation", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse(consultation)

		expect(result.success).toBe(true)
	})

	it("is ignored when an older client sends it, ticked or not", () => {
		for (const disclaimerAccepted of [true, false]) {
			const result = CreateDocumentReviewRequestSchema.safeParse({
				...consultation,
				disclaimerAccepted,
			})
			expect(result.success).toBe(true)
		}
	})

	it("still needs the requested time chosen in Find a Lawyer", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			...consultation,
			proposedSlots: [],
		})

		expect(result.success).toBe(false)
		expect(JSON.stringify(result.error?.issues)).toContain("proposedSlots")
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

import { describe, expect, it } from "vitest"

import {
	CreateDocumentReviewRequestSchema,
	DocumentReviewRequestSchema,
} from "./document-review-requests.schema.js"

const consultation = {
	title: "Legal advice",
	appointmentPurpose: "consultation" as const,
	sessionMode: "remote" as const,
	documents: [],
	proposedSlots: [new Date(Date.now() + 86_400_000).toISOString()],
	durationMinutes: 30,
	documentTypeIds: [],
	disclaimerAccepted: true,
}

describe("newly selected consultation areas of practice", () => {
	it("refuses a retired or placeholder value on a new consultation", () => {
		for (const field of ["test", "  TEST ", "Area of education"]) {
			const refused = CreateDocumentReviewRequestSchema.safeParse({
				...consultation,
				legalSpecializations: ["Criminal Law", field],
			})

			expect(refused.success).toBe(false)
			expect(JSON.stringify(refused.error?.issues)).toContain("legalSpecializations")
		}
	})

	it("accepts real presets and a genuine custom area", () => {
		const accepted = CreateDocumentReviewRequestSchema.safeParse({
			...consultation,
			legalSpecializations: ["Criminal Law", "Maritime Law", "testing"],
		})

		expect(accepted.success).toBe(true)
		if (accepted.success) {
			expect(accepted.data.legalSpecializations).toEqual([
				"Criminal Law",
				"Maritime Law",
				"testing",
			])
		}
	})

	it("does not apply the consultation rule to a notarization", () => {
		const notarization = CreateDocumentReviewRequestSchema.safeParse({
			title: "Affidavit",
			appointmentPurpose: "notarization",
			sessionMode: "remote",
			documentTypeIds: [],
			documents: [{ fileObjectId: "file_1", displayName: "affidavit.pdf" }],
			proposedSlots: [],
			legalSpecializations: ["test"],
		})

		expect(notarization.success).toBe(true)
	})

	it("still loads a stored placeholder on an existing review", () => {
		expect(
			DocumentReviewRequestSchema.shape.legalSpecializations.parse(["test", "Criminal Law"])
		).toEqual(["test", "Criminal Law"])
	})
})

import { describe, expect, it } from "vitest"

import {
	CreateDocumentReviewRequestSchema,
	DocumentReviewRequestFileSchema,
} from "./document-review-requests.schema.js"

describe("notarization document classification", () => {
	it("accepts a client request without a document type", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Affidavit notarization",
			documents: [{ fileObjectId: "file-1", displayName: "affidavit.pdf" }],
		})

		expect(result.success).toBe(true)
	})

	it("rejects a notarization request without documents", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Empty notarization request",
			documents: [],
		})

		expect(result.success).toBe(false)
	})

	it("accepts an ENP-populated document type on a response file", () => {
		const result = DocumentReviewRequestFileSchema.safeParse({
			fileObjectId: "file-1",
			displayName: "affidavit.pdf",
			documentType: "Affidavit",
			mimeType: "application/pdf",
			sizeBytes: 1_024,
			sortOrder: 0,
			notarizationType: "jurat",
			feePhp: 250,
			enpDocumentTypeId: "document-type-1",
			quicksignProjectId: null,
			createdAt: "2026-09-21T00:00:00.000Z",
		})

		expect(result.success).toBe(true)
	})
})

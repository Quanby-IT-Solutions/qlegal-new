import { describe, expect, it } from "vitest"

import {
	CreateDocumentReviewRequestSchema,
	DmsDocumentReferenceSchema,
	DocumentReviewRequestFileSchema,
} from "./document-review-requests.schema.js"

const reference = {
	recordId: "record-123",
	documentId: "document-2",
	requestId: "ab3f5af8-a293-4dc1-b605-27bb930f270e",
}
describe("DMS document references", () => {
	it("preserves the original record and document on each uploaded file", () => {
		const result = CreateDocumentReviewRequestSchema.parse({
			title: "Lease",
			documents: [
				{ fileObjectId: "file-1", dmsReference: reference },
				{ fileObjectId: "file-2", dmsReference: { ...reference, documentId: "document-3" } },
			],
		})
		expect(result.documents[0]?.dmsReference).toEqual(reference)
		expect(result.documents[1]?.dmsReference?.documentId).toBe("document-3")
	})
	it("keeps ordinary uploads compatible without a DMS reference", () => {
		expect(
			CreateDocumentReviewRequestSchema.parse({
				title: "Ordinary upload",
				documents: [{ fileObjectId: "file-1" }],
			}).documents[0]?.dmsReference
		).toBeUndefined()
		expect(DocumentReviewRequestFileSchema.shape.dmsReference.parse(undefined)).toBeUndefined()
	})
	it.each([
		{ recordId: "" },
		{ documentId: "" },
		{ requestId: "not-a-uuid" },
		{ recordId: "x".repeat(201) },
		{ returnUrl: "https://untrusted.example" },
	])("rejects malformed correlation or arbitrary destinations: %j", patch => {
		expect(DmsDocumentReferenceSchema.safeParse({ ...reference, ...patch }).success).toBe(false)
	})
})

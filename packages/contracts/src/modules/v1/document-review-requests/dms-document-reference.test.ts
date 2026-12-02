import { describe, expect, it } from "vitest"

import {
	CreateDocumentReviewRequestSchema,
	DmsDocumentMetadataSchema,
	DmsDocumentReferenceSchema,
	DmsNotarizedResultSchema,
	DocumentReviewRequestFileSchema,
} from "./document-review-requests.schema.js"

const reference = {
	recordId: "record-123",
	documentId: "document-2",
	requestId: "ab3f5af8-a293-4dc1-b605-27bb930f270e",
}
describe("DMS document references", () => {
	const batch = {
		dmsBatchId: "b1b79378-b339-4596-98fb-a963100d1553",
		title: "Two documents",
		documents: [
			{ fileObjectId: "one", dmsReference: reference },
			{
				fileObjectId: "two",
				dmsReference: {
					...reference,
					documentId: "other",
					requestId: "0d009f1a-156c-4eea-aefb-ac3d94f81727",
				},
			},
		],
	}
	it("accepts two distinct batch documents", () => {
		expect(CreateDocumentReviewRequestSchema.parse(batch).documents).toHaveLength(2)
	})
	it("accepts DMS-selected file details as non-authoritative metadata", () => {
		const metadata = {
			category: "Contracts and Agreements",
			subtype: "Lease Agreement",
			notarialAct: "Acknowledgment",
		}
		const parsed = CreateDocumentReviewRequestSchema.parse({
			...batch,
			documents: batch.documents.map(doc => ({ ...doc, dmsMetadata: metadata })),
		})
		expect(parsed.documents[0]?.dmsMetadata).toEqual(metadata)
		expect(DmsDocumentMetadataSchema.safeParse({ ...metadata, finalFee: 1000 }).success).toBe(false)
	})
	it.each(["documentId", "requestId", "recordId"] as const)(
		"rejects conflicting batch %s references",
		key => {
			const copy = structuredClone(batch)
			copy.documents[1]!.dmsReference[key] = key === "recordId" ? "another-record" : reference[key]
			expect(CreateDocumentReviewRequestSchema.safeParse(copy).success).toBe(false)
		}
	)
	it("requires an exact archived result identity for completion", () => {
		expect(
			DmsNotarizedResultSchema.safeParse({
				status: "completed",
				completedAt: null,
				fileId: null,
				appointmentId: null,
				checksumSha256: null,
				sizeBytes: null,
			}).success
		).toBe(false)
		expect(
			DmsNotarizedResultSchema.safeParse({
				status: "completed",
				completedAt: new Date().toISOString(),
				fileId: "archive-1",
				appointmentId: "appointment-1",
				signingDocumentFileId: "signing-doc-1",
				checksumSha256: "a".repeat(64),
				sizeBytes: 123,
			}).success
		).toBe(true)
	})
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

import { describe, expect, it } from "vitest"

import {
	CreateDocumentReviewRequestSchema,
	DocumentSigningDetailsSchema,
	SendDocumentReviewQuoteSchema,
} from "./document-review-requests.schema.js"

const HOUR_MS = 60 * 60 * 1000

function consultationInput(proposedSlots: string[]) {
	return {
		title: "Consultation",
		appointmentPurpose: "consultation" as const,
		sessionMode: "remote" as const,
		durationMinutes: 60,
		proposedSlots,
	}
}

function proposedSlotsIssue(input: unknown) {
	const result = CreateDocumentReviewRequestSchema.safeParse(input)
	if (result.success) return undefined
	return result.error.issues.find(issue => issue.path[0] === "proposedSlots")
}

describe("CreateDocumentReviewRequestSchema consultation scheduling", () => {
	it("rejects a consultation without a scheduled time", () => {
		expect(proposedSlotsIssue(consultationInput([]))?.message).toBe(
			"Choose a date and time for your consultation."
		)
	})

	it("rejects a past consultation time", () => {
		const past = new Date(Date.now() - HOUR_MS).toISOString()
		expect(proposedSlotsIssue(consultationInput([past]))).toBeDefined()
	})

	it("rejects more than one consultation time", () => {
		const a = new Date(Date.now() + HOUR_MS).toISOString()
		const b = new Date(Date.now() + 2 * HOUR_MS).toISOString()
		expect(proposedSlotsIssue(consultationInput([a, b]))).toBeDefined()
	})

	it("accepts one future consultation time", () => {
		const future = new Date(Date.now() + HOUR_MS).toISOString()
		expect(CreateDocumentReviewRequestSchema.safeParse(consultationInput([future])).success).toBe(
			true
		)
	})

	it("does not require a time for notarization", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			documents: [{ fileObjectId: "file-1" }],
		})
		expect(result.success).toBe(true)
	})
})

describe("SendDocumentReviewQuoteSchema", () => {
	it("accepts an optional consultation meeting time", () => {
		const at = new Date(Date.now() + HOUR_MS).toISOString()
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			consultationScheduledAt: at,
		})
		expect(result.success).toBe(true)
		if (result.success) expect(result.data.consultationScheduledAt).toBe(at)
	})

	it("requires document type and signing status confirmation for quoted files", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			lineItems: [
				{
					fileObjectId: "file-1",
					notarizationType: "acknowledgment",
					feePhp: 500,
					documentType: "Affidavit of Loss",
					signingMode: "live",
				},
			],
		})

		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues.map(issue => issue.path.join("."))).toEqual([
				"lineItems.0.documentTypeConfirmed",
				"lineItems.0.signingStatusConfirmed",
			])
		}
	})

	it("requires a reviewer counterproposal when the client time is rejected", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			clientTimeDecision: "propose_another_time",
		})

		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues).toContainEqual(
			expect.objectContaining({
				path: ["reviewerProposedSlot"],
			})
		)
		}
	})

	it("accepts a client time without requiring a counterproposal", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			clientTimeDecision: "accept_client_time",
		})

		expect(result.success).toBe(true)
	})
})

describe("DocumentSigningDetailsSchema", () => {
	const base = {
		mode: "pre_signed" as const,
		partyStructure: "individual" as const,
		principalCapacity: "representative" as const,
		parties: [
			{
				partyIndex: 0,
				name: "Maria Santos",
				signedAt: "2026-10-01",
				signedLocation: "Manila",
			},
		],
	}

	it("accepts representative capacity and pre-signed facts", () => {
		expect(DocumentSigningDetailsSchema.safeParse(base).success).toBe(true)
	})

	it("rejects incomplete pre-signed facts", () => {
		const result = DocumentSigningDetailsSchema.safeParse({
			...base,
			parties: [{ ...base.parties[0], signedAt: null }],
		})
		expect(result.success).toBe(false)
	})
})

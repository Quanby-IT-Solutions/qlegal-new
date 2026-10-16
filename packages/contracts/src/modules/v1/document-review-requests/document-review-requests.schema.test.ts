import { describe, expect, it } from "vitest"

import {
	CreateDocumentReviewRequestSchema,
	CreateEnpInitiatedDocumentReviewSchema,
	DocumentReviewRequestSchema,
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
		// A consultation is refused without it; these cases are about the schedule.
		disclaimerAccepted: true,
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

	it("trims a meeting address for an in-person quote", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			meetingAddress: "  123 Ayala Ave, Makati City  ",
		})
		expect(result.success).toBe(true)
		if (result.success) expect(result.data.meetingAddress).toBe("123 Ayala Ave, Makati City")
	})

	it("rejects a meeting address too short to find", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({ id: "r1", meetingAddress: "abc" })
		expect(result.success).toBe(false)
	})
})

describe("CreateEnpInitiatedDocumentReviewSchema", () => {
	const slotAt = new Date(Date.now() + HOUR_MS).toISOString()
	const lineItem = (fileObjectId: string) => ({
		fileObjectId,
		notarizationType: "jurat",
		feePhp: 500,
		edstCount: 1,
		signingMode: "live",
		expectedSessionSignerCount: 2,
		sessionSignerRoles: ["enp", "principal"],
		sessionSignerSlots: [
			{ role: "enp", scheduledAt: slotAt },
			{ role: "principal", scheduledAt: slotAt },
		],
		documentType: "Affidavit of Loss",
	})
	const payload = {
		paymentChannel: "altpaynet",
		quoteProposedSlots: [],
		enpRecordingRequested: false,
		signerAdmissionMode: "shared_room",
		lineItems: [lineItem("file-1")],
		clientUserId: "client-1",
		title: "Affidavit.pdf",
		sessionMode: "remote",
		documents: [{ fileObjectId: "file-1", displayName: "Affidavit.pdf" }],
	}

	it("accepts the payload the upload-for-client dialog sends", () => {
		const result = CreateEnpInitiatedDocumentReviewSchema.safeParse(payload)
		expect(result.success).toBe(true)
	})

	it("requires one line item per uploaded document", () => {
		const result = CreateEnpInitiatedDocumentReviewSchema.safeParse({
			...payload,
			documents: [...payload.documents, { fileObjectId: "file-2" }],
		})
		expect(result.success).toBe(false)
	})

	it("requires at least one document", () => {
		const result = CreateEnpInitiatedDocumentReviewSchema.safeParse({
			...payload,
			documents: [],
			lineItems: [],
		})
		expect(result.success).toBe(false)
	})

	it("requires external payment details when paying outside the platform", () => {
		const result = CreateEnpInitiatedDocumentReviewSchema.safeParse({
			...payload,
			paymentChannel: "external",
		})
		expect(result.success).toBe(false)
	})

	it("treats reviews without initiatedBy as client-initiated", () => {
		expect(DocumentReviewRequestSchema.shape.initiatedBy.parse(undefined)).toBe("client")
		expect(DocumentReviewRequestSchema.shape.initiatedBy.parse("enp")).toBe("enp")
	})
})

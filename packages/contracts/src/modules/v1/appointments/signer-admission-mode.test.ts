import { describe, expect, it } from "vitest"

import {
	CreateDocumentReviewRequestSchema,
	SendDocumentReviewQuoteSchema,
} from "../document-review-requests/document-review-requests.schema.js"
import {
	EnterpriseIntakeWorkflowSchema,
	UpsertEnterpriseIntakeWorkflowSchema,
} from "../enterprise-intake/enterprise-intake.schema.js"
import {
	DEFAULT_SIGNER_ADMISSION_MODE,
	isQueuedSignerAdmission,
	NewBookingSignerAdmissionModeSchema,
	QUEUED_SIGNER_ADMISSION_RETIRED_MESSAGE,
	SignerAdmissionModeEnum,
	validateSignerAdmissionMode,
} from "./signer-admission-mode.js"

describe("validateSignerAdmissionMode", () => {
	it("allows shared_room for any session", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "shared_room",
				sessionMode: "remote",
			})
		).toBeNull()
		expect(
			validateSignerAdmissionMode({
				mode: "shared_room",
				sessionMode: "in_person",
			})
		).toBeNull()
	})

	it("rejects queued_1to1 for in-person sessions", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				sessionMode: "in_person",
			})
		).toMatch(/remote or hybrid/i)
	})

	it("allows queued_1to1 for remote and hybrid sessions", () => {
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				sessionMode: "remote",
			})
		).toBeNull()
		expect(
			validateSignerAdmissionMode({
				mode: "queued_1to1",
				sessionMode: "hybrid",
			})
		).toBeNull()
	})
})

describe("new booking admission input", () => {
	it("keeps queued_1to1 on the response enum and rejects it on new inputs", () => {
		expect(SignerAdmissionModeEnum.safeParse("queued_1to1").success).toBe(true)
		const rejected = NewBookingSignerAdmissionModeSchema.safeParse("queued_1to1")
		expect(rejected.success).toBe(false)
		if (!rejected.success) {
			expect(rejected.error.issues[0]?.message).toBe(QUEUED_SIGNER_ADMISSION_RETIRED_MESSAGE)
		}
		expect(NewBookingSignerAdmissionModeSchema.parse("shared_room")).toBe("shared_room")
	})

	it("rejects queued_1to1 on create and send-quote, and still accepts a consultation", () => {
		const queuedCreate = CreateDocumentReviewRequestSchema.safeParse({
			title: "Affidavit",
			appointmentPurpose: "notarization",
			sessionMode: "remote",
			documents: [{ fileObjectId: "file-1" }],
			signerAdmissionMode: "queued_1to1",
		})
		expect(queuedCreate.success).toBe(false)
		if (!queuedCreate.success) {
			expect(queuedCreate.error.issues.map(issue => issue.message)).toContain(
				QUEUED_SIGNER_ADMISSION_RETIRED_MESSAGE
			)
		}

		const queuedQuote = SendDocumentReviewQuoteSchema.safeParse({
			id: "review-1",
			signerAdmissionMode: "queued_1to1",
			lineItems: [],
		})
		expect(queuedQuote.success).toBe(false)
		if (!queuedQuote.success) {
			expect(queuedQuote.error.issues.map(issue => issue.message)).toContain(
				QUEUED_SIGNER_ADMISSION_RETIRED_MESSAGE
			)
		}

		const consultation = CreateDocumentReviewRequestSchema.safeParse({
			title: "Legal advice",
			appointmentPurpose: "consultation",
			sessionMode: "remote",
			documents: [],
			proposedSlots: [new Date(Date.now() + 86_400_000).toISOString()],
			durationMinutes: 30,
			disclaimerAccepted: true,
		})
		expect(consultation.success).toBe(true)
	})

	it("rejects queued intake workflow input and still reads a legacy queued workflow", () => {
		const field = {
			key: "buyer",
			label: "Buyer",
			type: "text" as const,
			required: true,
			sortOrder: 0,
		}
		const rejected = UpsertEnterpriseIntakeWorkflowSchema.safeParse({
			legalTemplateFormId: "00000000-0000-4000-8000-000000000001",
			defaultEnpUserId: null,
			fields: [field],
			documentTitle: "Deed",
			notarizationType: "acknowledgment",
			signerAdmissionMode: "queued_1to1",
		})
		expect(rejected.success).toBe(false)

		const legacy = EnterpriseIntakeWorkflowSchema.safeParse({
			id: "wf-1",
			subOrgId: "org-1",
			legalTemplateFormId: "form-1",
			legalTemplateTitle: "Deed",
			defaultEnpUserId: null,
			defaultEnpName: null,
			enpAssignmentStrategy: "designated",
			fields: [field],
			documentTitle: "Deed",
			notarizationType: "acknowledgment",
			enpDocumentTypeIds: [],
			downstreamKind: "document_review",
			signerAdmissionMode: "queued_1to1",
			isActive: true,
		})
		expect(legacy.success).toBe(true)
	})
})

describe("isQueuedSignerAdmission", () => {
	it("detects queued mode", () => {
		expect(isQueuedSignerAdmission("queued_1to1")).toBe(true)
		expect(isQueuedSignerAdmission(DEFAULT_SIGNER_ADMISSION_MODE)).toBe(false)
		expect(isQueuedSignerAdmission(undefined)).toBe(false)
	})
})

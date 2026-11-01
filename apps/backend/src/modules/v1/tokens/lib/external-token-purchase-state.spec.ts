import type { paymentIntents } from "@repo/db/schema"

import {
	applyTokenPurchaseProofRejection,
	applyTokenPurchaseProofSubmission,
	assertCanCancelTokenPurchase,
	assertCanConfirmTokenPurchase,
	externalTokenPurchaseSummary,
	isExternalTokenPurchase,
} from "./external-token-purchase-state"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

const NOW = new Date("2026-10-13T08:00:00.000Z")

function makeIntent(
	overrides: Partial<PaymentIntentRow> = {},
	metadata: Record<string, unknown> = {}
): PaymentIntentRow {
	return {
		id: "pi-1",
		userId: "enp-1",
		amount: 500,
		currency: "PHP",
		status: "pending",
		description: "Token purchase · 10 tokens (bank transfer)",
		purpose: "token_purchase",
		provider: "external",
		appointmentId: null,
		hearingRoomId: null,
		enbAccessRequestId: null,
		externalId: null,
		billerooInvoiceReference: null,
		metadata: { tokensToCredit: 10, workspaceSubOrgId: "ws-1", ...metadata },
		paidAt: null,
		paidViaAdminOverride: false,
		settlementStatus: "not_applicable",
		settlementDueAt: null,
		settledAt: null,
		refundedAt: null,
		createdAt: NOW,
		updatedAt: NOW,
		...overrides,
	} as PaymentIntentRow
}

const PROOF = { proofFileObjectId: "file-1", referenceNo: " REF-9 " }

describe("isExternalTokenPurchase", () => {
	it("only matches bank-transfer Qredit purchases", () => {
		expect(isExternalTokenPurchase(makeIntent())).toBe(true)
		expect(isExternalTokenPurchase(makeIntent({ provider: "billeroo" }))).toBe(false)
		expect(isExternalTokenPurchase(makeIntent({ purpose: "meeting_session" }))).toBe(false)
		expect(isExternalTokenPurchase(null)).toBe(false)
	})
})

describe("externalTokenPurchaseSummary", () => {
	it("is awaiting proof for a fresh purchase", () => {
		expect(externalTokenPurchaseSummary(makeIntent())).toEqual({
			proofStatus: "awaiting_proof",
			referenceNo: null,
			proofSubmittedAt: null,
			rejectionReason: null,
			hasProof: false,
		})
	})

	it("is submitted while the proof is under review", () => {
		const intent = makeIntent(
			{ status: "processing" },
			{ proofFileObjectId: "file-1", referenceNo: "REF-9", proofSubmittedAt: NOW.toISOString() }
		)
		expect(externalTokenPurchaseSummary(intent)).toMatchObject({
			proofStatus: "submitted",
			referenceNo: "REF-9",
			hasProof: true,
		})
	})

	it("is rejected after a super admin sends it back", () => {
		const intent = makeIntent({}, { rejectionReason: "Wrong amount" })
		expect(externalTokenPurchaseSummary(intent)?.proofStatus).toBe("rejected")
	})

	it("is confirmed once succeeded", () => {
		const intent = makeIntent({ status: "succeeded" }, { proofFileObjectId: "file-1" })
		expect(externalTokenPurchaseSummary(intent)?.proofStatus).toBe("confirmed")
	})

	it("is null for non-external purchases", () => {
		expect(externalTokenPurchaseSummary(makeIntent({ provider: "billeroo" }))).toBeNull()
	})

	it("summarizes postpaid statement bank transfers", () => {
		expect(
			externalTokenPurchaseSummary(makeIntent({ purpose: "postpaid_statement" }))
		).toEqual({
			proofStatus: "awaiting_proof",
			referenceNo: null,
			proofSubmittedAt: null,
			rejectionReason: null,
			hasProof: false,
		})
	})
})

describe("applyTokenPurchaseProofSubmission", () => {
	it("moves pending to processing and stores the proof", () => {
		const next = applyTokenPurchaseProofSubmission(
			makeIntent({}, { rejectionReason: "Blurry" }),
			PROOF,
			NOW
		)
		expect(next.status).toBe("processing")
		expect(next.metadata).toMatchObject({
			tokensToCredit: 10,
			proofFileObjectId: "file-1",
			referenceNo: "REF-9",
			proofSubmittedAt: NOW.toISOString(),
			rejectionReason: null,
		})
	})

	it("accepts proof for a pending postpaid statement", () => {
		const next = applyTokenPurchaseProofSubmission(
			makeIntent({ purpose: "postpaid_statement" }),
			PROOF,
			NOW
		)
		expect(next.status).toBe("processing")
		expect(next.metadata).toMatchObject({
			proofFileObjectId: "file-1",
			referenceNo: "REF-9",
		})
	})

	it("rejects a second submission while under review", () => {
		expect(() =>
			applyTokenPurchaseProofSubmission(makeIntent({ status: "processing" }), PROOF, NOW)
		).toThrow("already waiting for Quanby")
	})

	it("rejects finished or non-external purchases", () => {
		expect(() =>
			applyTokenPurchaseProofSubmission(makeIntent({ status: "succeeded" }), PROOF, NOW)
		).toThrow("can no longer be updated")
		expect(() =>
			applyTokenPurchaseProofSubmission(makeIntent({ provider: "billeroo" }), PROOF, NOW)
		).toThrow("not a bank transfer")
	})
})

describe("applyTokenPurchaseProofRejection", () => {
	it("moves processing back to pending with the reason", () => {
		const intent = makeIntent(
			{ status: "processing" },
			{ proofFileObjectId: "file-1", referenceNo: "REF-9" }
		)
		const next = applyTokenPurchaseProofRejection(
			intent,
			{ reason: " Reference not found ", rejectedByUserId: "admin-1" },
			NOW
		)
		expect(next.status).toBe("pending")
		expect(next.metadata).toMatchObject({
			proofFileObjectId: null,
			referenceNo: null,
			rejectionReason: "Reference not found",
			rejectedByUserId: "admin-1",
			rejectedAt: NOW.toISOString(),
		})
	})

	it("requires a submitted proof", () => {
		expect(() =>
			applyTokenPurchaseProofRejection(makeIntent(), { reason: "x", rejectedByUserId: "a" }, NOW)
		).toThrow("no submitted proof")
	})
})

describe("assertCanConfirmTokenPurchase", () => {
	it("allows confirming a proof under review", () => {
		const intent = makeIntent({ status: "processing" }, { proofFileObjectId: "file-1" })
		expect(assertCanConfirmTokenPurchase(intent)).toBe(intent)
	})

	it("refuses anything not in processing", () => {
		expect(() => assertCanConfirmTokenPurchase(makeIntent())).toThrow("has not submitted proof")
		expect(() =>
			assertCanConfirmTokenPurchase(
				makeIntent({ status: "succeeded" }, { proofFileObjectId: "file-1" })
			)
		).toThrow("has not submitted proof")
	})
})

describe("assertCanCancelTokenPurchase", () => {
	it("allows cancelling before proof is under review", () => {
		const intent = makeIntent()
		expect(assertCanCancelTokenPurchase(intent)).toBe(intent)
	})

	it("refuses once proof is under review or finished", () => {
		expect(() => assertCanCancelTokenPurchase(makeIntent({ status: "processing" }))).toThrow(
			"under review"
		)
		expect(() => assertCanCancelTokenPurchase(makeIntent({ status: "succeeded" }))).toThrow(
			"can no longer be cancelled"
		)
	})
})

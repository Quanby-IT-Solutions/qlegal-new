import { ORPCError } from "@orpc/server"

import {
	applyExternalProofReceived,
	applyProofRejection,
	applyProofSubmission,
	assertCanConfirmExternalPayment,
	EXTERNAL_QUOTE_NO_OPEN_PAYMENT_MESSAGE,
	EXTERNAL_QUOTE_NOT_DIRECT_MESSAGE,
	externalPaymentBrandLabel,
	externalProofPausesQuoteTimer,
	externalQuotePaymentSummary,
	isExternalPaymentIntent,
	sameExternalDetails,
} from "./external-quote-payment-state"

const DETAILS = {
	method: "gcash" as const,
	accountName: "Juan Dela Cruz",
	accountNumber: "09171234567",
}
const NOW = new Date("2026-10-13T08:00:00.000Z")

function makeIntent(
	overrides: Record<string, unknown> = {},
	metadata: Record<string, unknown> = {}
) {
	return {
		id: "intent-1",
		provider: "external",
		purpose: "meeting_session",
		status: "pending",
		amount: 1500,
		metadata: { details: DETAILS, ...metadata },
		...overrides,
	} as never
}

describe("externalQuotePaymentSummary", () => {
	it("returns null for non-external intents", () => {
		expect(externalQuotePaymentSummary(null)).toBeNull()
		expect(externalQuotePaymentSummary(makeIntent({ provider: "esnapped" }))).toBeNull()
	})

	it("reports awaiting_proof for a fresh intent", () => {
		expect(externalQuotePaymentSummary(makeIntent())).toEqual({
			details: DETAILS,
			proofStatus: "awaiting_proof",
			referenceNo: null,
			proofSubmittedAt: null,
			rejectionReason: null,
			hasProof: false,
		})
	})

	it("reports submitted while the ENP reviews the proof", () => {
		const summary = externalQuotePaymentSummary(
			makeIntent(
				{ status: "processing" },
				{ proofFileObjectId: "file-1", referenceNo: "REF-1", proofSubmittedAt: NOW.toISOString() }
			)
		)
		expect(summary?.proofStatus).toBe("submitted")
		expect(summary?.referenceNo).toBe("REF-1")
		expect(summary?.hasProof).toBe(true)
	})

	it("reports rejected after the ENP rejects the proof", () => {
		const summary = externalQuotePaymentSummary(
			makeIntent({}, { rejectionReason: "Amount not received" })
		)
		expect(summary?.proofStatus).toBe("rejected")
		expect(summary?.rejectionReason).toBe("Amount not received")
	})
})

describe("applyProofSubmission", () => {
	it("moves a pending intent to processing and clears a previous rejection", () => {
		const result = applyProofSubmission(
			makeIntent({}, { rejectionReason: "Blurry", rejectedAt: NOW.toISOString() }),
			{ proofFileObjectId: "file-2", referenceNo: "  REF-2 " },
			NOW
		)
		expect(result.status).toBe("processing")
		expect(result.metadata).toMatchObject({
			details: DETAILS,
			proofFileObjectId: "file-2",
			referenceNo: "REF-2",
			proofSubmittedAt: NOW.toISOString(),
			rejectionReason: null,
			rejectedAt: null,
		})
	})

	it("allows replace while under review", () => {
		const result = applyProofSubmission(
			makeIntent(
				{ status: "processing" },
				{ proofFileObjectId: "file-1", referenceNo: "OLD", pausedQuoteRemainingMs: 60_000 }
			),
			{ proofFileObjectId: "file-2", referenceNo: "  NEW-REF " },
			NOW
		)
		expect(result.status).toBe("processing")
		expect(result.metadata).toMatchObject({
			proofFileObjectId: "file-2",
			referenceNo: "NEW-REF",
			proofSubmittedAt: NOW.toISOString(),
			pausedQuoteRemainingMs: 60_000,
			rejectionReason: null,
			rejectedAt: null,
		})
	})

	it("refuses processing intents that have no proof yet", () => {
		expect(() =>
			applyProofSubmission(
				makeIntent({ status: "processing" }, { proofFileObjectId: null }),
				{ proofFileObjectId: "file-2", referenceNo: "REF" },
				NOW
			)
		).toThrow(ORPCError)
	})

	it("refuses intents that are not external", () => {
		expect(() =>
			applyProofSubmission(
				makeIntent({ provider: "esnapped" }),
				{ proofFileObjectId: "f", referenceNo: "r" },
				NOW
			)
		).toThrow(/not set up for direct payment/)
	})

	it("stores the quote time left when proof pauses the payment window", () => {
		const result = applyProofSubmission(
			makeIntent(),
			{ proofFileObjectId: "file-3", referenceNo: "REF-3", pausedQuoteRemainingMs: 125_000.8 },
			NOW
		)
		expect(result.metadata.pausedQuoteRemainingMs).toBe(125_000)
	})

	it("refuses settled intents", () => {
		expect(() =>
			applyProofSubmission(
				makeIntent({ status: "succeeded" }),
				{ proofFileObjectId: "f", referenceNo: "r" },
				NOW
			)
		).toThrow(/can no longer be updated/)
	})
})

describe("applyProofRejection", () => {
	it("moves processing back to pending and clears the proof", () => {
		const result = applyProofRejection(
			makeIntent(
				{ status: "processing" },
				{ proofFileObjectId: "file-1", referenceNo: "REF-1", proofSubmittedAt: NOW.toISOString() }
			),
			" Amount not received ",
			NOW
		)
		expect(result.status).toBe("pending")
		expect(result.metadata).toMatchObject({
			proofFileObjectId: null,
			referenceNo: null,
			proofSubmittedAt: null,
			pausedQuoteRemainingMs: null,
			rejectionReason: "Amount not received",
			rejectedAt: NOW.toISOString(),
		})
	})

	it("refuses when no proof is under review", () => {
		expect(() => applyProofRejection(makeIntent(), "reason", NOW)).toThrow(/no submitted proof/)
	})
})

describe("applyExternalProofReceived", () => {
	it("moves a pending quote to processing without inventing a file", () => {
		const result = applyExternalProofReceived(
			makeIntent(),
			{
				referenceNo: " REF-OUTSIDE ",
				reasonEvidenceNote: "ENP confirmed receipt by phone",
				actorUserId: "superadmin-1",
			},
			NOW
		)
		expect(result.status).toBe("processing")
		expect(result.metadata).toMatchObject({
			proofFileObjectId: null,
			referenceNo: "REF-OUTSIDE",
			proofReceivedOutsidePlatform: true,
			proofReceivedOutsidePlatformByUserId: "superadmin-1",
			proofReceiptNote: "ENP confirmed receipt by phone",
		})
		const recoveredIntent = makeIntent({ status: result.status }, result.metadata)
		expect(() => assertCanConfirmExternalPayment(recoveredIntent)).not.toThrow()
	})

	it("does not allow settled payments to be recovered", () => {
		expect(() =>
			applyExternalProofReceived(
				makeIntent({ status: "succeeded" }),
				{
					referenceNo: "REF",
					reasonEvidenceNote: "Confirmed",
					actorUserId: "superadmin-1",
				},
				NOW
			)
		).toThrow(/no longer awaiting proof/)
	})
})

describe("externalProofPausesQuoteTimer", () => {
	it("pauses while a quote proof is under review", () => {
		expect(
			externalProofPausesQuoteTimer(
				makeIntent({ status: "processing" }, { proofFileObjectId: "file-1" })
			)
		).toBe(true)
	})

	it("pauses when the receipt is stored but the proof form has not finished", () => {
		expect(
			externalProofPausesQuoteTimer(
				makeIntent({ status: "pending" }, { proofFileObjectId: "file-1" })
			)
		).toBe(true)
	})

	it("does not pause meeting-extension proofs or unsubmitted quotes", () => {
		expect(externalProofPausesQuoteTimer(makeIntent())).toBe(false)
		expect(
			externalProofPausesQuoteTimer(
				makeIntent(
					{ status: "processing" },
					{ proofFileObjectId: "file-1", renMeetingExtension: true }
				)
			)
		).toBe(false)
		expect(
			externalProofPausesQuoteTimer(
				makeIntent(
					{ status: "pending" },
					{ proofFileObjectId: "file-1", renMeetingExtension: true }
				)
			)
		).toBe(false)
	})
})

describe("assertCanConfirmExternalPayment", () => {
	it("allows confirming a submitted proof", () => {
		const intent = makeIntent({ status: "processing" }, { proofFileObjectId: "file-1" })
		expect(assertCanConfirmExternalPayment(intent)).toBe(intent)
	})

	it("refuses before the client submits proof", () => {
		expect(() => assertCanConfirmExternalPayment(makeIntent())).toThrow(/has not submitted proof/)
	})

	it("RON-187: uses a distinct message when there is no open payment", () => {
		expect(() => assertCanConfirmExternalPayment(null)).toThrow(
			EXTERNAL_QUOTE_NO_OPEN_PAYMENT_MESSAGE
		)
	})

	it("RON-187: keeps the channel message when the intent is not external", () => {
		expect(() =>
			assertCanConfirmExternalPayment(makeIntent({ provider: "esnapped" }))
		).toThrow(EXTERNAL_QUOTE_NOT_DIRECT_MESSAGE)
	})
})

describe("sameExternalDetails", () => {
	it("ignores surrounding whitespace", () => {
		expect(sameExternalDetails(DETAILS, { ...DETAILS, accountName: " Juan Dela Cruz " })).toBe(true)
	})

	it("detects a changed account number", () => {
		expect(sameExternalDetails(DETAILS, { ...DETAILS, accountNumber: "09998887777" })).toBe(false)
	})
})

describe("receipt helpers", () => {
	it("flags external intents so receipts skip the processing fee", () => {
		expect(isExternalPaymentIntent(makeIntent())).toBe(true)
		expect(isExternalPaymentIntent(makeIntent({ provider: "tlpe" }))).toBe(false)
		expect(isExternalPaymentIntent(null)).toBe(false)
	})

	it("labels the payment option with the method", () => {
		expect(externalPaymentBrandLabel(makeIntent({ status: "succeeded" }))).toBe(
			"GCash (paid directly to notary)"
		)
		expect(
			externalPaymentBrandLabel(
				makeIntent({}, { details: { ...DETAILS, method: "bank_transfer", bankName: "BDO" } })
			)
		).toBe("Bank transfer (paid directly to notary)")
		expect(externalPaymentBrandLabel(makeIntent({ provider: "esnapped" }))).toBeNull()
	})
})

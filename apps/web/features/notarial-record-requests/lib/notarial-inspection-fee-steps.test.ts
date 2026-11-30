import { describe, expect, it } from "vitest"

import type { NotarialRecordRequestDetail } from "@repo/contracts"

import { enpReviewPanel, notarialNextStep } from "./notarial-review-steps"

const base: NotarialRecordRequestDetail["review"] = {
	enpUseOnly: null,
	requirementsNote: null,
	principalResponses: [],
	qreditCharged: false,
	fee: null,
	fulfilment: {
		schedule: null,
		approvedNature: [],
		authorizedCopy: false,
		attendanceConfirmedAt: null,
		inspectionEntrySignedAt: null,
		outcomeRecordedAt: null,
		approvedItems: [],
		releaseMode: null,
		releaseInstructions: "",
		releasedAt: null,
	},
}

const fee = (paymentSubmittedAt: string | null): NotarialRecordRequestDetail["review"] => ({
	...base,
	fee: {
		feePhp: 500,
		notes: "",
		paymentInstructions: "GCash 0917",
		quotedAt: "2026-11-30T00:00:00.000Z",
		paymentReference: paymentSubmittedAt ? "REF1" : null,
		paymentProofFileObjectId: paymentSubmittedAt ? "f1" : null,
		paymentSubmittedAt,
		paidAt: null,
	},
})

describe("inspection fee steps (RON-158)", () => {
	it("asks the ENP to confirm a submitted inspection payment", () => {
		expect(enpReviewPanel({ kind: "inspection", status: "awaiting_payment", review: fee(null) })).toBe(
			"none"
		)
		expect(
			enpReviewPanel({
				kind: "inspection",
				status: "awaiting_payment",
				review: fee("2026-11-30T01:00:00.000Z"),
			})
		).toBe("confirm_payment")
	})

	it("returns to the approve / decline review once paid", () => {
		expect(enpReviewPanel({ kind: "inspection", status: "paid", review: base })).toBe(
			"inspection_review"
		)
	})

	it("words the next step for both sides", () => {
		expect(notarialNextStep("inspection", "awaiting_payment", "principal")).toMatch(/Pay the inspection fee/)
		expect(notarialNextStep("inspection", "awaiting_payment", "enp", true)).toMatch(/confirm/)
		expect(notarialNextStep("inspection", "paid", "enp")).toMatch(/Approve and schedule/)
		expect(notarialNextStep("inspection", "paid", "principal")).toMatch(/schedule your inspection/)
	})
})
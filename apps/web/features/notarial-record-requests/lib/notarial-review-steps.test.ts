import { describe, expect, it } from "vitest"

import type { NotarialRecordRequestDetail } from "@repo/contracts"

import {
	enpReviewPanel,
	formatPhp,
	notarialNextStep,
	principalCanSubmitInfo,
} from "./notarial-review-steps"

const review: NotarialRecordRequestDetail["review"] = {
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

describe("notarial review steps (RON-146)", () => {
	it("offers the ENP the right decisions per status", () => {
		expect(enpReviewPanel({ kind: "inspection", status: "under_review", review })).toBe(
			"inspection_review"
		)
		expect(enpReviewPanel({ kind: "inspection", status: "declined", review })).toBe("none")
		expect(enpReviewPanel({ kind: "reproduction", status: "received", review })).toBe(
			"reproduction_accept"
		)
		expect(enpReviewPanel({ kind: "reproduction", status: "accepted", review })).toBe("fee_quote")
		expect(enpReviewPanel({ kind: "reproduction", status: "awaiting_payment", review })).toBe(
			"none"
		)
		expect(
			enpReviewPanel({
				kind: "reproduction",
				status: "awaiting_payment",
				review: {
					...review,
					fee: {
						feePhp: 500,
						notes: "",
						paymentInstructions: "GCash",
						quotedAt: "2026-11-29T00:00:00Z",
						paymentReference: "REF",
						paymentProofFileObjectId: "f",
						paymentSubmittedAt: "2026-11-29T01:00:00Z",
						paidAt: null,
					},
				},
			})
		).toBe("confirm_payment")
		expect(enpReviewPanel({ kind: "reproduction", status: "paid", review })).toBe(
			"start_verification"
		)
		expect(enpReviewPanel({ kind: "reproduction", status: "under_verification", review })).toBe(
			"reproduction_decision"
		)
	})

	it("words the next step for the principal and the ENP", () => {
		expect(notarialNextStep("reproduction", "received", "enp")).toMatch(/1 Qredit/)
		expect(notarialNextStep("reproduction", "awaiting_payment", "principal")).toMatch(/Pay the fee/)
		expect(notarialNextStep("reproduction", "awaiting_payment", "principal", true)).toMatch(
			/Waiting for the notary/
		)
		expect(notarialNextStep("inspection", "pending_requirements", "principal")).toMatch(
			/Submit the additional requirements/
		)
		expect(notarialNextStep("inspection", "declined", "principal")).toBeNull()
	})

	it("lets the principal answer only requirements and Unable to Verify", () => {
		expect(principalCanSubmitInfo("inspection", "pending_requirements")).toBe(true)
		expect(principalCanSubmitInfo("reproduction", "unable_to_verify")).toBe(true)
		expect(principalCanSubmitInfo("reproduction", "pending_requirements")).toBe(false)
		expect(formatPhp(1500)).toBe("₱1,500")
	})

	it("guides the scheduled inspection and the release (RON-147)", () => {
		expect(enpReviewPanel({ kind: "inspection", status: "approved_scheduled", review })).toBe(
			"inspection_fulfilment"
		)
		expect(enpReviewPanel({ kind: "reproduction", status: "approved", review })).toBe(
			"reproduction_release"
		)
		const f = { attendanceConfirmedAt: null, inspectionEntrySignedAt: null, releaseMode: null }
		expect(notarialNextStep("inspection", "approved_scheduled", "principal", false, f)).toMatch(
			/Confirm your attendance/
		)
		expect(
			notarialNextStep("inspection", "approved_scheduled", "principal", false, {
				...f,
				attendanceConfirmedAt: "2026-11-29T00:00:00Z",
			})
		).toMatch(/sign the inspection entry/)
		expect(
			notarialNextStep("inspection", "approved_scheduled", "enp", false, {
				...f,
				attendanceConfirmedAt: "x",
				inspectionEntrySignedAt: "y",
			})
		).toMatch(/Record the outcome/)
		expect(
			notarialNextStep("reproduction", "released", "principal", false, {
				...f,
				releaseMode: "electronic",
			})
		).toMatch(/Download it/)
	})
})

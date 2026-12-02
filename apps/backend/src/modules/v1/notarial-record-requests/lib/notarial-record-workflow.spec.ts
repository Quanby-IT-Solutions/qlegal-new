import { buildInspectionApprovalNotice, buildReproductionAcknowledgment } from "@repo/contracts"

import {
	enpUseOnlyForPdf,
	inspectionApprovalNotice,
	inspectionDenialNotice,
	notarialAvailableDocuments,
	notarialNextStatus,
	notarialReviewActor,
	notarialReviewState,
	notarialTransitionError,
	reproductionAcknowledgment,
	reproductionApprovalNotice,
	reproductionUnableToVerifyNotice,
	type NoticeContext,
} from "./notarial-record-workflow"

const ctx: NoticeContext = {
	referenceNo: "REP-20261129-AAAAAA",
	dateLabel: "November 29, 2026",
	prefill: {
		enpUserId: "enp-1",
		enpName: "Atty. Ana Reyes",
		enpAddress: "Makati",
		commissionNo: "NPN-123",
		enfName: "NotarioPH by QLegal",
		dateOfNotarization: "November 20, 2026",
		documentType: "Deed of Absolute Sale",
		documentTitle: "Deed of Sale – Lot 5",
		principals: "Juan Dela Cruz",
		witnesses: "",
		enbEntryNo: "ENB-2026-0007",
		mode: "ren",
		throughEmail: "chrisma@quanbyit.com",
		requester: { fullName: "Juan", address: "", email: "", contactNo: "" },
	},
	requester: { name: "Juan Dela Cruz", email: "juan@example.com", contact: "0917" },
	dateOfRequest: "November 25, 2026",
	enpContact: "ana@example.com",
}

describe("notarial record review workflow (RON-146)", () => {
	it("moves an inspection through review, requirements, approval and denial", () => {
		const ins = (status: string) => ({ kind: "inspection" as const, status })
		expect(notarialNextStatus("open", ins("received"))).toBe("under_review")
		expect(notarialNextStatus("requestRequirements", ins("under_review"))).toBe(
			"pending_requirements"
		)
		expect(notarialNextStatus("submitAdditionalInfo", ins("pending_requirements"))).toBe(
			"under_review"
		)
		expect(notarialNextStatus("approveInspection", ins("under_review"))).toBe("approved_scheduled")
		expect(notarialTransitionError("declineInspection", ins("pending_requirements"))).toBeNull()
		expect(notarialTransitionError("approveInspection", ins("declined"))).toMatch(/moved on/)
		expect(notarialTransitionError("acceptReproduction", ins("received"))).toMatch(/not available/)
	})

	it("moves a reproduction through accept, fee, payment, verification and decisions", () => {
		const rep = (status: string) => ({ kind: "reproduction" as const, status })
		expect(notarialNextStatus("acceptReproduction", rep("received"))).toBe("accepted")
		expect(notarialNextStatus("returnReproduction", rep("received"))).toBe("cancelled")
		expect(notarialTransitionError("returnReproduction", rep("accepted"))).not.toBeNull()
		expect(notarialNextStatus("sendFeeQuote", rep("accepted"))).toBe("awaiting_payment")
		expect(notarialNextStatus("submitPayment", rep("awaiting_payment"))).toBe("awaiting_payment")
		expect(notarialNextStatus("confirmPayment", rep("awaiting_payment"))).toBe("paid")
		expect(notarialTransitionError("startVerification", rep("awaiting_payment"))).not.toBeNull()
		expect(notarialNextStatus("startVerification", rep("paid"))).toBe("under_verification")
		expect(notarialTransitionError("approveReproduction", rep("paid"))).not.toBeNull()
		expect(notarialNextStatus("unableToVerify", rep("under_verification"))).toBe("unable_to_verify")
		expect(notarialNextStatus("submitAdditionalInfo", rep("unable_to_verify"))).toBe(
			"under_verification"
		)
		expect(notarialNextStatus("approveReproduction", rep("under_verification"))).toBe("approved")
	})

	it("lets only the ENP decide and only the principal answer or pay", () => {
		expect(notarialReviewActor("acceptReproduction")).toBe("enp")
		expect(notarialReviewActor("approveInspection")).toBe("enp")
		expect(notarialReviewActor("saveEnpUseOnly")).toBe("enp")
		expect(notarialReviewActor("submitPayment")).toBe("principal")
		expect(notarialReviewActor("submitAdditionalInfo")).toBe("principal")
	})

	it("lists issued notices after the signed request", () => {
		expect(
			notarialAvailableDocuments({
				kind: "reproduction",
				notices: { reproduction_acknowledgment: {} },
			})
		).toEqual(["reproduction_request", "reproduction_acknowledgment"])
		expect(notarialAvailableDocuments({ kind: "inspection", notices: null })).toEqual([
			"inspection_request",
		])
	})

	it("builds the notices from the record and the ENP inputs", () => {
		const approval = inspectionApprovalNotice(ctx, {
			id: "r",
			method: "virtual",
			date: "Dec 3, 2026",
			time: "10:00 AM",
			venueOrMeeting: "Meet link",
			approvedNature: ["virtual_inspection", "virtual_inspection"],
			authorizedCopy: true,
		})
		expect(approval.details.enbEntryNo).toBe("ENB-2026-0007")
		expect(approval.approvedNature).toEqual(["virtual_inspection"])
		expect(JSON.stringify(buildInspectionApprovalNotice(approval))).toContain("Meet link")

		const denial = inspectionDenialNotice(ctx, {
			id: "r",
			reasons: ["overly_broad"],
			explanation: "Too broad",
		})
		expect(denial.reasons).toEqual(["overly_broad"])

		const ack = reproductionAcknowledgment(ctx)
		expect(ack.dateOfRequest).toBe("November 25, 2026")
		expect(ack.details.requestingParty).toBe("Juan Dela Cruz")
		expect(JSON.stringify(buildReproductionAcknowledgment(ack))).toContain("1 Qredit")

		const approved = reproductionApprovalNotice(ctx, {
			id: "r",
			approvedItems: ["notarial_record_copy"],
			releaseMode: "electronic",
		})
		expect(approved.verification.mode).toBe("ren")

		const unable = reproductionUnableToVerifyNotice(ctx, {
			id: "r",
			reasons: ["no_matching_entry"],
			additionalInformation: "Send the entry date",
		})
		expect(unable.additionalInformation).toBe("Send the entry date")
	})

	it("fills the ENP-use-only block only on the ENP copy and maps review state", () => {
		expect(
			enpUseOnlyForPdf({
				stored: null,
				referenceNo: "INS-1",
				dateReceived: "a",
				enpName: "Ana",
				date: "b",
			})
		).toMatchObject({ referenceNo: "INS-1", enpSignatureName: null, date: null })
		const state = notarialReviewState({
			enpUseOnly: { identityVerification: "verified", remarks: "ok" },
			requirementsNote: null,
			principalResponses: [],
			qreditChargedAt: new Date("2026-11-29T00:00:00Z"),
			feePhp: 500,
			feeNotes: null,
			feePaymentInstructions: "GCash 0917",
			feeQuotedAt: new Date("2026-11-29T01:00:00Z"),
			paymentReference: null,
			paymentProofFileObjectId: null,
			paymentSubmittedAt: null,
			paidAt: null,
		})
		expect(state.qreditCharged).toBe(true)
		expect(state.enpUseOnly?.identityVerification).toBe("verified")
		expect(state.fee).toMatchObject({
			feePhp: 500,
			paymentInstructions: "GCash 0917",
			paidAt: null,
		})
	})
})

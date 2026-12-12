import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	GetNotarialRecordDocumentSchema,
	NotarialRecordDocumentPdfSchema,
	NotarialRecordPrefillSchema,
	NotarialRecordRefSchema,
	NotarialRecordRequestDetailSchema,
	NotarialRecordRequestIdSchema,
	NotarialRecordRequestSummarySchema,
	SubmitInspectionRequestSchema,
	SubmitNotarialRecordRequestResultSchema,
	SubmitReproductionRequestSchema,
} from "./notarial-record-request.schema.js"
import {
	ApproveInspectionInputSchema,
	ApproveReproductionInputSchema,
	DeclineInspectionInputSchema,
	EnpUseOnlyInputSchema,
	GetNotarialReleaseCopyInputSchema,
	InspectionMeetingJoinSchema,
	ListNotarialRequestsForEnpInputSchema,
	MarkInspectionNoShowInputSchema,
	NotarialRecordRequestEnpSummarySchema,
	NotarialRecordRequestSecretarySummarySchema,
	NotarialRecordRequestIdInputSchema,
	NotarialReleaseCopySchema,
	RecordInspectionOutcomeInputSchema,
	ReleaseReproductionInputSchema,
	RequestRequirementsInputSchema,
	ReturnReproductionInputSchema,
	SendNotarialFeeQuoteInputSchema,
	SignInspectionEntryInputSchema,
	SubmitAdditionalInfoInputSchema,
	SubmitNotarialPaymentInputSchema,
	UnableToVerifyInputSchema,
} from "./notarial-record-review.schema.js"

const TAG = "Notarial Record Requests"

/** RON-142 — Inspection and Reproduction requests about an existing ENB entry. */
export const notarialRecordRequestsContract = {
	getPrefill: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/prefill",
			summary:
				"Record details for an Inspection / Reproduction request, prefilled from the chosen ENB record (record owner only) (RON-144)",
			tags: [TAG],
		})
		.input(NotarialRecordRefSchema)
		.output(NotarialRecordPrefillSchema),

	submitInspection: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/inspection",
			summary:
				"Submit an e-signed Third-Party Request for Scheduled Inspection (Template A). Routed only to the originating ENP (RON-144)",
			tags: [TAG],
		})
		.input(SubmitInspectionRequestSchema)
		.output(SubmitNotarialRecordRequestResultSchema),

	submitReproduction: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/reproduction",
			summary:
				"Submit an e-signed Request for Reproduction, Copy, and Verification (Template B). Routed only to the originating ENP (RON-145)",
			tags: [TAG],
		})
		.input(SubmitReproductionRequestSchema)
		.output(SubmitNotarialRecordRequestResultSchema),

	listMine: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/mine",
			summary: "The principal's Inspection / Reproduction requests, newest first (RON-144)",
			tags: [TAG],
		})
		.output(z.array(NotarialRecordRequestSummarySchema)),

	listForEnp: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/enp",
			summary:
				"Inspection / Reproduction requests routed to the originating ENP (or read-only for that ENP's secretary) (RON-146)",
			tags: [TAG],
		})
		.input(ListNotarialRequestsForEnpInputSchema)
		.output(z.array(NotarialRecordRequestEnpSummarySchema)),

	listForSecretary: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/secretary",
			summary:
				"Inspection / Reproduction requests for every ENP the secretary covers (secretary console) (RON-160)",
			tags: [TAG],
		})
		.output(z.array(NotarialRecordRequestSecretarySummarySchema)),

	// Keep static list paths above `/{id}` so Nest/Express never treat `enp` / `mine` / `secretary` as ids.
	get: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/{id}",
			summary:
				"One Inspection / Reproduction request (principal, originating ENP or their secretary) (RON-144)",
			tags: [TAG],
		})
		.input(NotarialRecordRequestIdSchema)
		.output(NotarialRecordRequestDetailSchema),

	saveEnpUseOnly: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/enp-use-only",
			summary: "Save the FOR QUANBY LEGAL / ENP USE ONLY block (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(EnpUseOnlyInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	requestRequirements: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/requirements",
			summary: "Inspection: Pending Additional Requirements (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(RequestRequirementsInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	submitAdditionalInfo: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/additional-info",
			summary: "Principal answers a requirements request or an Unable to Verify notice (RON-146)",
			tags: [TAG],
		})
		.input(SubmitAdditionalInfoInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	approveInspection: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/approve-inspection",
			summary:
				"Inspection: approve with the schedule and issue the Notice of Approval (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(ApproveInspectionInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	declineInspection: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/decline-inspection",
			summary:
				"Inspection: decline with reasons and issue the Notice of Denial (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(DeclineInspectionInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	acceptReproduction: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/accept",
			summary:
				"Reproduction: accept, debit 1 Qredit and issue the Acknowledgment (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(NotarialRecordRequestIdInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	returnReproduction: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/return",
			summary:
				"Reproduction: return before acceptance with a reason; no Qredit (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(ReturnReproductionInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	sendFeeQuote: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/fee-quote",
			summary: "Reproduction: send the optional ENP processing fee (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(SendNotarialFeeQuoteInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	submitPayment: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/payment",
			summary: "Principal submits a direct payment reference and proof for the fee (RON-146)",
			tags: [TAG],
		})
		.input(SubmitNotarialPaymentInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	confirmPayment: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/confirm-payment",
			summary: "Reproduction: confirm the fee payment (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(NotarialRecordRequestIdInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	startVerification: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/start-verification",
			summary: "Reproduction: move to Under Verification (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(NotarialRecordRequestIdInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	approveReproduction: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/approve-reproduction",
			summary:
				"Reproduction: approve with release instructions and issue the Notice of Approval (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(ApproveReproductionInputSchema)
		.output(NotarialRecordRequestDetailSchema),
	unableToVerify: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/unable-to-verify",
			summary: "Reproduction: issue the Notice of Unable to Verify (originating ENP) (RON-146)",
			tags: [TAG],
		})
		.input(UnableToVerifyInputSchema)
		.output(NotarialRecordRequestDetailSchema),

	confirmAttendance: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/confirm-attendance",
			summary: "Inspection: confirm attendance (principal) (RON-147)",
			tags: [TAG],
		})
		.input(NotarialRecordRequestIdInputSchema)
		.output(NotarialRecordRequestDetailSchema),

	scheduleInspectionRelease: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/schedule-inspection-release",
			summary:
				"Reproduction made available for inspection: schedule the inspection and issue the Notice of Approval (originating ENP or ENP Secretary) (RON-161)",
			tags: [TAG],
		})
		.input(ApproveInspectionInputSchema)
		.output(NotarialRecordRequestDetailSchema),

	rescheduleInspection: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/reschedule",
			summary:
				"Inspection: reschedule and re-issue the Notice of Approval (originating ENP) (RON-147)",
			tags: [TAG],
		})
		.input(ApproveInspectionInputSchema)
		.output(NotarialRecordRequestDetailSchema),

	markNoShow: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/no-show",
			summary: "Inspection: mark the requester as a no-show (originating ENP) (RON-147)",
			tags: [TAG],
		})
		.input(MarkInspectionNoShowInputSchema)
		.output(NotarialRecordRequestDetailSchema),

	signInspectionEntry: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/inspection-entry",
			summary: "Inspection: e-sign the separate, dated ENB access entry (principal) (RON-147)",
			tags: [TAG],
		})
		.input(SignInspectionEntryInputSchema)
		.output(NotarialRecordRequestDetailSchema),

	recordInspectionOutcome: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/outcome",
			summary:
				"Inspection: record identity verification and the outcome (originating ENP) (RON-147)",
			tags: [TAG],
		})
		.input(RecordInspectionOutcomeInputSchema)
		.output(NotarialRecordRequestDetailSchema),

	releaseReproduction: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/release",
			summary: "Reproduction: record the release (originating ENP) (RON-147)",
			tags: [TAG],
		})
		.input(ReleaseReproductionInputSchema)
		.output(NotarialRecordRequestDetailSchema),

	getReleaseCopy: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/{id}/release/{item}",
			summary:
				"Reproduction: a released item as a PDF (the principal's own released copy) (RON-147)",
			tags: [TAG],
		})
		.input(GetNotarialReleaseCopyInputSchema)
		.output(NotarialReleaseCopySchema),

	joinInspectionMeeting: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/{id}/meeting/join",
			summary:
				"Inspection: join the built-in video room for a scheduled virtual inspection (principal or originating ENP only) (RON-157)",
			tags: [TAG],
		})
		.input(NotarialRecordRequestIdInputSchema)
		.output(InspectionMeetingJoinSchema),

	getDocumentPdf: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/{id}/documents/{document}",
			summary:
				"A request letter or notice as the branded PDF (principal, originating ENP or their secretary) (RON-148)",
			tags: [TAG],
		})
		.input(GetNotarialRecordDocumentSchema)
		.output(NotarialRecordDocumentPdfSchema),
}

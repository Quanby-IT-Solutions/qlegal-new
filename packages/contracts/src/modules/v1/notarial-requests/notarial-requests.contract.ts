import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	AdminApproveNotarialRequestInputSchema,
	AdminDeclineNotarialRequestInputSchema,
	AdminListNotarialRequestsInputSchema,
	AdminRejectNotarialRequestPaymentInputSchema,
	GetNotarialRequestDocumentSchema,
	ListNotarialRequestEnpsInputSchema,
	NotarialRequestDetailSchema,
	NotarialRequestDocumentPdfSchema,
	NotarialRequestEnpDecisionInputSchema,
	NotarialRequestEnpFeeInputSchema,
	NotarialRequestEnpOptionSchema,
	NotarialRequestEntryMatchInputSchema,
	NotarialRequestEntryMatchResultSchema,
	NotarialRequestIdSchema,
	NotarialRequestSummarySchema,
	SubmitCtcNotarialRequestSchema,
	SubmitNotarialRequestPaymentInputSchema,
	SubmitNotarialRequestResultSchema,
} from "./notarial-request.schema.js"

const TAG = "Notarial Requests"

/**
 * Notarial Request (CTC first): client request → chosen ENP agree/disagree → client pays
 * NotarioPH → super admin final decision and release. Static paths sit above `/{id}`.
 */
export const notarialRequestsContract = {
	listEnps: oc
		.route({
			method: "GET",
			path: "/notarial-requests/enps",
			summary: "Certified ENPs a client can address a notarial request to",
			tags: [TAG],
		})
		.input(ListNotarialRequestEnpsInputSchema)
		.output(z.array(NotarialRequestEnpOptionSchema)),

	matchEntry: oc
		.route({
			method: "POST",
			path: "/notarial-requests/entry-match",
			summary:
				"Whether an ENB entry number exists in the chosen ENP's book. Returns matched only (rate-limited)",
			tags: [TAG],
		})
		.input(NotarialRequestEntryMatchInputSchema)
		.output(NotarialRequestEntryMatchResultSchema),

	submitCtc: oc
		.route({
			method: "POST",
			path: "/notarial-requests/ctc",
			summary: "Submit an e-signed Certified True Copy request to the chosen ENP",
			tags: [TAG],
		})
		.input(SubmitCtcNotarialRequestSchema)
		.output(SubmitNotarialRequestResultSchema),

	listMine: oc
		.route({
			method: "GET",
			path: "/notarial-requests/mine",
			summary: "The client's notarial requests, newest first",
			tags: [TAG],
		})
		.output(z.array(NotarialRequestSummarySchema)),

	listForEnp: oc
		.route({
			method: "GET",
			path: "/notarial-requests/enp",
			summary: "Notarial requests addressed to the signed-in ENP",
			tags: [TAG],
		})
		.output(z.array(NotarialRequestSummarySchema)),

	adminList: oc
		.route({
			method: "GET",
			path: "/notarial-requests/admin",
			summary: "Every notarial request with the ENP decision and payment status (super admin)",
			tags: [TAG],
		})
		.input(AdminListNotarialRequestsInputSchema)
		.output(z.array(NotarialRequestSummarySchema)),

	get: oc
		.route({
			method: "GET",
			path: "/notarial-requests/{id}",
			summary: "One notarial request (client owner, the chosen ENP, or super admin)",
			tags: [TAG],
		})
		.input(NotarialRequestIdSchema)
		.output(NotarialRequestDetailSchema),

	cancel: oc
		.route({
			method: "POST",
			path: "/notarial-requests/{id}/cancel",
			summary: "Client cancels a request the ENP has not decided yet",
			tags: [TAG],
		})
		.input(NotarialRequestIdSchema)
		.output(NotarialRequestDetailSchema),

	enpDecide: oc
		.route({
			method: "POST",
			path: "/notarial-requests/{id}/enp-decision",
			summary: "The chosen ENP agrees (with verification results) or disagrees (with reasons)",
			tags: [TAG],
		})
		.input(NotarialRequestEnpDecisionInputSchema)
		.output(NotarialRequestDetailSchema),

	enpUpdateFee: oc
		.route({
			method: "POST",
			path: "/notarial-requests/{id}/enp-fee",
			summary: "The ENP changes the processing fee while the request awaits payment",
			tags: [TAG],
		})
		.input(NotarialRequestEnpFeeInputSchema)
		.output(NotarialRequestDetailSchema),

	submitPayment: oc
		.route({
			method: "POST",
			path: "/notarial-requests/{id}/payment",
			summary: "Client submits the payment reference and proof (the ENP-set fee to NotarioPH)",
			tags: [TAG],
		})
		.input(SubmitNotarialRequestPaymentInputSchema)
		.output(NotarialRequestDetailSchema),

	adminConfirmPayment: oc
		.route({
			method: "POST",
			path: "/notarial-requests/{id}/admin/confirm-payment",
			summary: "Super admin confirms the payment",
			tags: [TAG],
		})
		.input(NotarialRequestIdSchema)
		.output(NotarialRequestDetailSchema),

	adminRejectPayment: oc
		.route({
			method: "POST",
			path: "/notarial-requests/{id}/admin/reject-payment",
			summary: "Super admin returns the payment to the client with a note",
			tags: [TAG],
		})
		.input(AdminRejectNotarialRequestPaymentInputSchema)
		.output(NotarialRequestDetailSchema),

	adminApprove: oc
		.route({
			method: "POST",
			path: "/notarial-requests/{id}/admin/approve",
			summary:
				"Super admin approves (ENP agreed and paid): issues the Notice of Approval and releases the copy",
			tags: [TAG],
		})
		.input(AdminApproveNotarialRequestInputSchema)
		.output(NotarialRequestDetailSchema),

	adminDecline: oc
		.route({
			method: "POST",
			path: "/notarial-requests/{id}/admin/decline",
			summary: "Super admin records the decline and issues the Notice of Declined Request",
			tags: [TAG],
		})
		.input(AdminDeclineNotarialRequestInputSchema)
		.output(NotarialRequestDetailSchema),

	getDocumentPdf: oc
		.route({
			method: "GET",
			path: "/notarial-requests/{id}/documents/{document}",
			summary: "A request letter or notice as the branded PDF",
			tags: [TAG],
		})
		.input(GetNotarialRequestDocumentSchema)
		.output(NotarialRequestDocumentPdfSchema),
}

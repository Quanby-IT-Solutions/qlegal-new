import { oc } from "@orpc/contract"
import { z } from "zod"

import { MeetingPaymentBrandsSchema } from "../appointments/appointments.schema.js"
import {
	AcceptDocumentReviewQuoteResponseSchema,
	AcceptDocumentReviewQuoteSchema,
	AdvanceDocumentReviewQuicksignResponseSchema,
	ApproveDocumentReviewRequestResponseSchema,
	ApproveDocumentReviewRequestSchema,
	CreateDocumentReviewRequestSchema,
	CreateUploadLimitPaymentInputSchema,
	CreateUploadLimitPaymentResultSchema,
	DeclineDocumentReviewQuoteSchema,
	DocumentReviewClientKycIdSchema,
	DocumentReviewRequestIdSchema,
	DocumentReviewRequestSchema,
	EnsureDocumentReviewQuoteAppointmentResponseSchema,
	EnsureDocumentReviewQuoteAppointmentSchema,
	GetUploadLimitPaymentStatusInputSchema,
	PrepareDocumentReviewQuicksignSigningResponseSchema,
	PrepareDocumentReviewQuicksignSigningSchema,
	RejectDocumentReviewRequestSchema,
	SelectDocumentReviewOfferSchema,
	SendDocumentReviewQuoteSchema,
	UploadLimitPaymentStatusSchema,
} from "./document-review-requests.schema.js"

export const documentReviewRequestsContract = {
	list: oc
		.route({
			method: "GET",
			path: "/document-review-requests",
			summary: "List document review requests (scoped: client sees sent, ENP sees received)",
			tags: ["Document Review Requests"],
		})
		.output(z.array(DocumentReviewRequestSchema)),

	get: oc
		.route({
			method: "GET",
			path: "/document-review-requests/{id}",
			summary: "Get a document review request by ID",
			tags: ["Document Review Requests"],
		})
		.input(DocumentReviewRequestIdSchema)
		.output(DocumentReviewRequestSchema),

	create: oc
		.route({
			method: "POST",
			path: "/document-review-requests",
			summary: "Client creates a document review request and sends it to an ENP",
			tags: ["Document Review Requests"],
		})
		.input(CreateDocumentReviewRequestSchema)
		.output(DocumentReviewRequestSchema),

	approve: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/approve",
			summary: "ENP approves IEN review: starts a QuickSign document queue",
			tags: ["Document Review Requests"],
		})
		.input(ApproveDocumentReviewRequestSchema)
		.output(ApproveDocumentReviewRequestResponseSchema),

	sendQuote: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/send-quote",
			summary: "ENP validates the review and sends a per-document quote to the client",
			tags: ["Document Review Requests"],
		})
		.input(SendDocumentReviewQuoteSchema)
		.output(DocumentReviewRequestSchema),

	acceptQuote: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/accept-quote",
			summary: "Client accepts the ENP quote (REN meeting or IEN QuickSign)",
			tags: ["Document Review Requests"],
		})
		.input(AcceptDocumentReviewQuoteSchema)
		.output(AcceptDocumentReviewQuoteResponseSchema),

	selectOffer: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/select-offer",
			summary:
				"Client selects one open-pool marketplace offer; assigns the ENP and materializes the quote for pay/accept",
			tags: ["Document Review Requests"],
		})
		.input(SelectDocumentReviewOfferSchema)
		.output(DocumentReviewRequestSchema),

	ensureQuoteAppointment: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/quote-appointment",
			summary: "Ensure a staging quote_sent appointment exists for Pay now checkout",
			tags: ["Document Review Requests"],
		})
		.input(EnsureDocumentReviewQuoteAppointmentSchema)
		.output(EnsureDocumentReviewQuoteAppointmentResponseSchema),

	declineQuote: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/decline-quote",
			summary: "Client declines the ENP quote",
			tags: ["Document Review Requests"],
		})
		.input(DeclineDocumentReviewQuoteSchema)
		.output(DocumentReviewRequestSchema),

	advanceQuicksign: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/quicksign-next",
			summary:
				"After the current IEN QuickSign document is fully signed, start the next document from the same review",
			tags: ["Document Review Requests"],
		})
		.input(DocumentReviewRequestIdSchema)
		.output(AdvanceDocumentReviewQuicksignResponseSchema),

	prepareQuicksignSigning: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/prepare-quicksign-signing",
			summary:
				"IEN QuickSign: bootstrap and/or initiate DocOnChain signing projects before plotting (one document or entire review queue)",
			tags: ["Document Review Requests"],
		})
		.input(PrepareDocumentReviewQuicksignSigningSchema)
		.output(PrepareDocumentReviewQuicksignSigningResponseSchema),

	reject: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/reject",
			summary: "ENP rejects the review with a reason",
			tags: ["Document Review Requests"],
		})
		.input(RejectDocumentReviewRequestSchema)
		.output(DocumentReviewRequestSchema),

	cancel: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/cancel",
			summary: "Client cancels their own pending review request",
			tags: ["Document Review Requests"],
		})
		.input(DocumentReviewRequestIdSchema)
		.output(DocumentReviewRequestSchema),

	claim: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/claim",
			summary: "Certified ENP claims an open client upload and becomes the assigned notary",
			tags: ["Document Review Requests"],
		})
		.input(DocumentReviewRequestIdSchema)
		.output(DocumentReviewRequestSchema),

	getClientKycId: oc
		.route({
			method: "GET",
			path: "/document-review-requests/{id}/client-kyc-id",
			summary:
				"ENP (or secretary) loads the client's stored KYC ID image(s) for in-app document review",
			tags: ["Document Review Requests"],
		})
		.input(DocumentReviewRequestIdSchema)
		.output(DocumentReviewClientKycIdSchema),

	getUploadLimitPaymentStatus: oc
		.route({
			method: "GET",
			path: "/document-review-requests/upload-limit/payment-status",
			summary: "Client upload-limit upgrade payment status and available tiers",
			tags: ["Document Review Requests"],
		})
		.input(GetUploadLimitPaymentStatusInputSchema)
		.output(UploadLimitPaymentStatusSchema),

	listUploadLimitPaymentBrands: oc
		.route({
			method: "GET",
			path: "/document-review-requests/upload-limit/payment-brands",
			summary: "List TLPE brands for document upload-limit upgrade checkout",
			tags: ["Document Review Requests"],
		})
		.output(MeetingPaymentBrandsSchema),

	createUploadLimitPayment: oc
		.route({
			method: "POST",
			path: "/document-review-requests/upload-limit/payment",
			summary: "Create TLPE checkout to raise this request's aggregate upload limit",
			tags: ["Document Review Requests"],
		})
		.input(CreateUploadLimitPaymentInputSchema)
		.output(CreateUploadLimitPaymentResultSchema),
}

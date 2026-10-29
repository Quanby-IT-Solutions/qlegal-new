import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	AppointmentEdstDocumentSchema,
	AppointmentEdstDocumentsResponseSchema,
	ListAppointmentEdstDocumentsSchema,
	UpdateAppointmentDocumentEdstSchema,
} from "../appointments/edst.schema.js"
import {
	AcceptAssignedEnpSchema,
	AcceptDocumentReviewQuoteResponseSchema,
	AcceptDocumentReviewQuoteSchema,
	AdvanceDocumentReviewQuicksignResponseSchema,
	ApproveDocumentReviewRequestResponseSchema,
	ApproveDocumentReviewRequestSchema,
	ClaimDocumentReviewRequestSchema,
	CreateDocumentReviewRequestSchema,
	CreateEnpInitiatedDocumentReviewSchema,
	DeclineDocumentReviewQuoteSchema,
	DenyAssignedEnpSchema,
	DocumentReviewClientKycIdSchema,
	DocumentReviewRequestIdSchema,
	DocumentReviewRequestSchema,
	EnpClientSchema,
	EnsureDocumentReviewQuoteAppointmentResponseSchema,
	EnsureDocumentReviewQuoteAppointmentSchema,
	ListEnpClientsInputSchema,
	PrepareDocumentReviewQuicksignSigningResponseSchema,
	PrepareDocumentReviewQuicksignSigningSchema,
	RejectDocumentReviewRequestSchema,
	RemoveDocumentReviewFileSchema,
	ReplaceDocumentReviewFileSchema,
	SaveHybridParticipantsSchema,
	SelectDocumentReviewOfferSchema,
	SendDocumentReviewQuoteSchema,
	UploadDocumentReviewFileVersionSchema,
} from "./document-review-requests.schema.js"

export const documentReviewRequestsContract = {
	getByDmsBatch: oc
		.route({
			method: "GET",
			path: "/document-review-requests/by-dms-batch/{batchId}",
			summary: "Recover the authenticated client’s DMS batch",
			tags: ["Document Review Requests"],
		})
		.input(z.object({ batchId: z.string().uuid() }))
		.output(DocumentReviewRequestSchema),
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

	listEdstDocuments: oc
		.route({
			method: "GET",
			path: "/document-review-requests/{id}/edst-documents",
			summary:
				"ENP or assigned secretary lists uploaded instruments with eDST stamps and their BIR receipt details",
			tags: ["Document Review Requests"],
		})
		.input(ListAppointmentEdstDocumentsSchema)
		.output(AppointmentEdstDocumentsResponseSchema),

	updateDocumentEdst: oc
		.route({
			method: "PUT",
			path: "/document-review-requests/{id}/edst-documents/{fileObjectId}",
			summary:
				"ENP or assigned secretary records BIR eDST receipt details printed on the notarial certificate",
			tags: ["Document Review Requests"],
		})
		.input(UpdateAppointmentDocumentEdstSchema)
		.output(AppointmentEdstDocumentSchema),

	create: oc
		.route({
			method: "POST",
			path: "/document-review-requests",
			summary: "Client creates a document review request and sends it to an ENP",
			tags: ["Document Review Requests"],
		})
		.input(CreateDocumentReviewRequestSchema)
		.output(DocumentReviewRequestSchema),

	listEnpClients: oc
		.route({
			method: "GET",
			path: "/document-review-requests/enp/clients",
			summary:
				"ENP lists clients they may upload documents for (past requests/appointments, or same firm)",
			tags: ["Document Review Requests"],
		})
		.input(ListEnpClientsInputSchema)
		.output(z.array(EnpClientSchema)),

	createByEnpWithQuote: oc
		.route({
			method: "POST",
			path: "/document-review-requests/enp/upload-with-quote",
			summary:
				"ENP uploads prepared documents for a client and sends the quote in one step (client lands on pay)",
			tags: ["Document Review Requests"],
		})
		.input(CreateEnpInitiatedDocumentReviewSchema)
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

	saveHybridParticipants: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/hybrid-participants",
			summary: "Save hybrid additional principals/witnesses and their IEN/REN setup",
			tags: ["Document Review Requests"],
		})
		.input(SaveHybridParticipantsSchema)
		.output(DocumentReviewRequestSchema),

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
			summary:
				"Client declines the ENP quote. Open-pool uploads return to the pool; direct and ENP-initiated uploads are closed instead",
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
			summary:
				"ENP rejects the review or cancels a sent quote. Open-pool uploads return to the pool; direct bookings are cancelled",
			tags: ["Document Review Requests"],
		})
		.input(RejectDocumentReviewRequestSchema)
		.output(DocumentReviewRequestSchema),

	cancel: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/cancel",
			summary:
				"Client withdraws an open upload, returns a pool upload to the open pool, or cancels a direct booking",
			tags: ["Document Review Requests"],
		})
		.input(DocumentReviewRequestIdSchema)
		.output(DocumentReviewRequestSchema),

	replaceFile: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/replace-file",
			summary:
				"Client replaces one uploaded document before a quote is sent (waiting for a notary, or approved but not yet quoted)",
			tags: ["Document Review Requests"],
		})
		.input(ReplaceDocumentReviewFileSchema)
		.output(DocumentReviewRequestSchema),

	uploadFileVersion: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/upload-file-version",
			summary:
				"Client or assigned ENP uploads a new version of one document; only the newest version is signed",
			tags: ["Document Review Requests"],
		})
		.input(UploadDocumentReviewFileVersionSchema)
		.output(DocumentReviewRequestSchema),

	removeFile: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/files/{fileObjectId}/remove",
			summary:
				"Assigned ENP soft-removes one document from an open, pending, or quoted request. The stored file is kept.",
			tags: ["Document Review Requests"],
		})
		.input(RemoveDocumentReviewFileSchema)
		.output(DocumentReviewRequestSchema),

	claim: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/claim",
			summary:
				"Certified ENP approves an open client upload (exclusive claim); up to 3 active exclusive uploads at a time; each ENP may approve a given upload only once. A claimToken from the client's share link claims through a live deck reservation. A client denial blocks that ENP for 30 minutes, then they may approve again.",
			tags: ["Document Review Requests"],
		})
		.input(ClaimDocumentReviewRequestSchema)
		.output(DocumentReviewRequestSchema),

	acceptAssignedEnp: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/accept-enp",
			summary: "Client accepts the ENP who approved their upload so that ENP can send a quote",
			tags: ["Document Review Requests"],
		})
		.input(AcceptAssignedEnpSchema)
		.output(DocumentReviewRequestSchema),

	denyAssignedEnp: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/deny-enp",
			summary:
				"Client denies the ENP who approved their upload. Pool uploads return to the open pool; direct bookings are cancelled",
			tags: ["Document Review Requests"],
		})
		.input(DenyAssignedEnpSchema)
		.output(DocumentReviewRequestSchema),

	passDeckOffer: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/pass-deck-offer",
			summary:
				"ENP passes on their exclusive decking offer for an open upload; the deck advances to the next ENP immediately",
			tags: ["Document Review Requests"],
		})
		.input(DocumentReviewRequestIdSchema)
		.output(DocumentReviewRequestSchema),

	pauseDeckOffer: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/pause-deck-offer",
			summary: "ENP freezes their decking turn while a document is open",
			tags: ["Document Review Requests"],
		})
		.input(DocumentReviewRequestIdSchema)
		.output(DocumentReviewRequestSchema),

	resumeDeckOffer: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/resume-deck-offer",
			summary: "ENP starts their decking turn clock again after closing a document",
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
}

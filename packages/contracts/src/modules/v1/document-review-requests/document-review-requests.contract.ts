import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	AppointmentEdstDocumentSchema,
	AppointmentEdstDocumentsResponseSchema,
	ListAppointmentEdstDocumentsSchema,
	UpdateAppointmentDocumentEdstSchema,
} from "../appointments/edst.schema.js"
import { AvailableDocumentSchema } from "./available-documents.js"
import {
	ApproveCtcReviewSchema,
	CtcRequestLetterPdfSchema,
	DenyCtcReviewSchema,
	GetCtcLetterPdfSchema,
	GetCtcRequestLetterPdfSchema,
	SendCtcReviewQuoteSchema,
} from "./ctc-decision.schema.js"
import {
	AcceptAssignedEnpSchema,
	AcceptDocumentReviewQuoteResponseSchema,
	AcceptDocumentReviewQuoteSchema,
	AdvanceDocumentReviewQuicksignResponseSchema,
	ApproveDocumentReviewRequestResponseSchema,
	ApproveDocumentReviewRequestSchema,
	CancelDocumentReviewRequestSchema,
	ClaimDocumentReviewRequestSchema,
	CreateDocumentReviewRequestSchema,
	CreateEnpInitiatedDocumentReviewSchema,
	DeclineDocumentReviewQuoteSchema,
	DenyAssignedEnpSchema,
	DocumentReviewClientKycIdInputSchema,
	DocumentReviewClientKycIdSchema,
	DocumentReviewRequestIdSchema,
	DocumentReviewRequestSchema,
	EnpClientSchema,
	EnpFailedUploadAttemptSchema,
	EnsureDocumentReviewQuoteAppointmentResponseSchema,
	EnsureDocumentReviewQuoteAppointmentSchema,
	ListEnpClientsInputSchema,
	ListEnpFailedUploadAttemptsInputSchema,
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
import {
	SearchSignerAccountsResponseSchema,
	SearchSignerAccountsSchema,
} from "./signer-account-search.schema.js"

export const documentReviewRequestsContract = {
	searchSignerAccounts: oc
		.route({
			method: "POST",
			path: "/document-review-requests/signer-accounts/search",
			summary:
				"Signed-in uploader looks up registered accounts by email or legal name to fill a signer card (email and name parts only, rate limited)",
			tags: ["Document Review Requests"],
		})
		.input(SearchSignerAccountsSchema)
		.output(SearchSignerAccountsResponseSchema),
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

	listAvailableDocuments: oc
		.route({
			method: "GET",
			path: "/document-review-requests/enp/available-documents",
			summary:
				"ENP lists unclaimed open-pool documents by type. Other roles are forbidden. File contents stay on the existing review access rules.",
			tags: ["Document Review Requests"],
		})
		.output(z.array(AvailableDocumentSchema)),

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
			summary: "ENP lists registered clients by name or email for upload-on-behalf",
			tags: ["Document Review Requests"],
		})
		.input(ListEnpClientsInputSchema)
		.output(z.array(EnpClientSchema)),

	listFailedUploadAttempts: oc
		.route({
			method: "GET",
			path: "/document-review-requests/enp/failed-upload-attempts",
			summary:
				"ENP lists recent directed (QR / directory) client uploads that failed before a review was created",
			tags: ["Document Review Requests"],
		})
		.input(ListEnpFailedUploadAttemptsInputSchema)
		.output(z.array(EnpFailedUploadAttemptSchema)),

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
				"ENP declines the review or cancels a sent quote. Open-pool uploads return to the pool; direct bookings are marked declined (rejected)",
			tags: ["Document Review Requests"],
		})
		.input(RejectDocumentReviewRequestSchema)
		.output(DocumentReviewRequestSchema),

	approveCtc: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/ctc/approve",
			summary:
				"Assigned ENP approves a paid Certified True Copy request: signing starts and the client gets the Notice of Approval",
			tags: ["Document Review Requests"],
		})
		.input(ApproveCtcReviewSchema)
		.output(DocumentReviewRequestSchema),

	denyCtc: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/ctc/deny",
			summary:
				"Assigned ENP denies a paid Certified True Copy request with reasons and an explanation; the client gets the Notice of Denial (no refund)",
			tags: ["Document Review Requests"],
		})
		.input(DenyCtcReviewSchema)
		.output(DocumentReviewRequestSchema),

	getCtcRequestLetterPdf: oc
		.route({
			method: "GET",
			path: "/document-review-requests/{id}/ctc-request-letter/{fileObjectId}",
			summary:
				"The principal's e-signed Copy Request letter for a Certified True Copy document, as a PDF (client, assigned ENP or their secretary)",
			tags: ["Document Review Requests"],
		})
		.input(GetCtcRequestLetterPdfSchema)
		.output(CtcRequestLetterPdfSchema),

	sendCtcQuote: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/ctc-quote",
			summary:
				"Originating ENP sets the fee and sends the quote for an approved Certified True Copy (RON-126)",
			tags: ["Document Review Requests"],
		})
		.input(SendCtcReviewQuoteSchema)
		.output(DocumentReviewRequestSchema),

	startCtcCertification: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/ctc/start-certification",
			summary:
				"Originating ENP hands a paid Certified True Copy to QuickSign when the automatic handoff stalled; returns the reason when it cannot (RON-209)",
			tags: ["Document Review Requests"],
		})
		.input(DocumentReviewRequestIdSchema)
		.output(DocumentReviewRequestSchema),

	getCtcLetterPdf: oc
		.route({
			method: "GET",
			path: "/document-review-requests/{id}/ctc-letter",
			summary:
				"The issued Certified True Copy Approval or Denial letter, as a PDF (client, originating ENP or their secretary) (RON-125)",
			tags: ["Document Review Requests"],
		})
		.input(GetCtcLetterPdfSchema)
		.output(CtcRequestLetterPdfSchema),

	cancel: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/cancel",
			summary:
				"Client cancels a review request or chooses whether a pool upload returns to the pool",
			tags: ["Document Review Requests"],
		})
		.input(CancelDocumentReviewRequestSchema)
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
				"Assigned ENP soft-removes one document from an open, pending, or quoted request; the client can do the same before a quote is sent. The stored file is kept.",
			tags: ["Document Review Requests"],
		})
		.input(RemoveDocumentReviewFileSchema)
		.output(DocumentReviewRequestSchema),

	claim: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/claim",
			summary:
				"Certified ENP approves an open client upload (first to claim); up to 3 active exclusive uploads at a time; each ENP may approve a given upload only once. Open uploads are available to every eligible certified ENP with no per-ENP timer. ENP approval is final — the client is not asked to accept or deny. A historical client denial still blocks that ENP for 30 minutes.",
			tags: ["Document Review Requests"],
		})
		.input(ClaimDocumentReviewRequestSchema)
		.output(DocumentReviewRequestSchema),

	acceptAssignedEnp: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/accept-enp",
			summary:
				"Retired. ENP approval is final, so this does not change the request and returns 409",
			tags: ["Document Review Requests"],
		})
		.input(AcceptAssignedEnpSchema)
		.output(DocumentReviewRequestSchema),

	denyAssignedEnp: oc
		.route({
			method: "POST",
			path: "/document-review-requests/{id}/deny-enp",
			summary:
				"Retired. ENP approval is final, so this does not change the request and returns 409",
			tags: ["Document Review Requests"],
		})
		.input(DenyAssignedEnpSchema)
		.output(DocumentReviewRequestSchema),

	getClientKycId: oc
		.route({
			method: "GET",
			path: "/document-review-requests/{id}/client-kyc-id",
			summary:
				"ENP (or secretary) loads government ID image(s) for in-app document review. Scoped to the opened file so requester-only uploads show the first principal.",
			tags: ["Document Review Requests"],
		})
		.input(DocumentReviewClientKycIdInputSchema)
		.output(DocumentReviewClientKycIdSchema),
}

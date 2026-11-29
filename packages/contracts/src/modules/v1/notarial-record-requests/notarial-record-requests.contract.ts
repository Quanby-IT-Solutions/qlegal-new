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

/** RON-142 — Inspection and Reproduction requests about an existing ENB entry. */
export const notarialRecordRequestsContract = {
	getPrefill: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/prefill",
			summary:
				"Record details for an Inspection / Reproduction request, prefilled from the chosen ENB record (record owner only) (RON-144)",
			tags: ["Notarial Record Requests"],
		})
		.input(NotarialRecordRefSchema)
		.output(NotarialRecordPrefillSchema),

	submitInspection: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/inspection",
			summary:
				"Submit an e-signed Third-Party Request for Scheduled Inspection (Template A). Routed only to the originating ENP (RON-144)",
			tags: ["Notarial Record Requests"],
		})
		.input(SubmitInspectionRequestSchema)
		.output(SubmitNotarialRecordRequestResultSchema),

	submitReproduction: oc
		.route({
			method: "POST",
			path: "/notarial-record-requests/reproduction",
			summary:
				"Submit an e-signed Request for Reproduction, Copy, and Verification (Template B). Routed only to the originating ENP (RON-145)",
			tags: ["Notarial Record Requests"],
		})
		.input(SubmitReproductionRequestSchema)
		.output(SubmitNotarialRecordRequestResultSchema),

	listMine: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/mine",
			summary: "The principal's Inspection / Reproduction requests, newest first (RON-144)",
			tags: ["Notarial Record Requests"],
		})
		.output(z.array(NotarialRecordRequestSummarySchema)),

	get: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/{id}",
			summary:
				"One Inspection / Reproduction request (principal, originating ENP or their secretary) (RON-144)",
			tags: ["Notarial Record Requests"],
		})
		.input(NotarialRecordRequestIdSchema)
		.output(NotarialRecordRequestDetailSchema),

	getDocumentPdf: oc
		.route({
			method: "GET",
			path: "/notarial-record-requests/{id}/documents/{document}",
			summary:
				"A request letter or notice as the branded PDF (principal, originating ENP or their secretary) (RON-148)",
			tags: ["Notarial Record Requests"],
		})
		.input(GetNotarialRecordDocumentSchema)
		.output(NotarialRecordDocumentPdfSchema),
}

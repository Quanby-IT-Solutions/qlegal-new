import { oc } from "@orpc/contract"
import { z } from "zod"

import { MeetingPaymentBrandsSchema } from "../appointments/appointments.schema.js"
import { RegistryActSchema } from "../registry/registry.schema.js"
import {
	CtcRecordPrefillSchema,
	CtcRecordRefSchema,
	SubmitCtcRequestResultSchema,
	SubmitCtcRequestSchema,
} from "./ctc-request.schema.js"
import {
	CreateCtcPaymentInputSchema,
	CreateCtcPaymentResultSchema,
	CtcPaymentStatusSchema,
	CtcRequestIdSchema,
	RequestVoidDocumentSchema,
	SignedDocumentSchema,
} from "./signed.schema.js"

export const signedContract = {
	listDocuments: oc
		.route({
			method: "GET",
			path: "/signed/documents",
			summary: "List completed signed documents for the current client",
			tags: ["Signed"],
		})
		.output(z.array(SignedDocumentSchema)),

	getCtcRequestPrefill: oc
		.route({
			method: "GET",
			path: "/signed/documents/certified-true-copy/prefill",
			summary:
				"Copy Request letter fields prefilled from the chosen ENB record (RON-127). Booking client only.",
			tags: ["Signed"],
		})
		.input(CtcRecordRefSchema)
		.output(CtcRecordPrefillSchema),

	submitCtcRequest: oc
		.route({
			method: "POST",
			path: "/signed/documents/certified-true-copy",
			summary:
				"Submit an e-signed Copy Request letter with the required supporting files. Routed only to the ENP who notarized the record (RON-127).",
			tags: ["Signed"],
		})
		.input(SubmitCtcRequestSchema)
		.output(SubmitCtcRequestResultSchema),

	requestVoid: oc
		.route({
			method: "POST",
			path: "/signed/documents/void-request",
			summary: "Request that the ENP void a completed notarized document in the notarial registry",
			tags: ["Signed"],
		})
		.input(RequestVoidDocumentSchema)
		.output(RegistryActSchema),

	getCtcPaymentStatus: oc
		.route({
			method: "GET",
			path: "/signed/ctc/{requestId}/payment",
			summary: "Certified true copy AltPayNet payment status for the requesting client",
			tags: ["Signed"],
		})
		.input(CtcRequestIdSchema)
		.output(CtcPaymentStatusSchema),

	listCtcPaymentBrands: oc
		.route({
			method: "GET",
			path: "/signed/ctc/{requestId}/payment-brands",
			summary: "AltPayNet TLPE payment brands for a certified true copy request",
			tags: ["Signed"],
		})
		.input(CtcRequestIdSchema)
		.output(MeetingPaymentBrandsSchema),

	createCtcPayment: oc
		.route({
			method: "POST",
			path: "/signed/ctc/{requestId}/payment",
			summary: "Start AltPayNet checkout for a certified true copy request",
			tags: ["Signed"],
		})
		.input(CreateCtcPaymentInputSchema)
		.output(CreateCtcPaymentResultSchema),

	simulateCtcPayment: oc
		.route({
			method: "POST",
			path: "/signed/ctc/{requestId}/payment/simulate",
			summary: "Mark CTC payment as paid in TLPE sandbox (development only)",
			tags: ["Signed"],
		})
		.input(CtcRequestIdSchema)
		.output(CtcPaymentStatusSchema),
}

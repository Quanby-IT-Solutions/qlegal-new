import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ListIenAttestationsResponseSchema,
	ListQuicksignIenAttestationsSchema,
	RecordQuicksignIenAttestationSchema,
} from "../ien-attestation/ien-attestation.schema.js"
import {
	CreateQuicksignProjectSchema,
	QuicksignAddSignerSchema,
	QuicksignApplyPresignedSealResponseSchema,
	QuicksignFinalizeResponseSchema,
	QuicksignFinalizeSchema,
	QuicksignIdSchema,
	QuicksignPlotCompleteResponseSchema,
	QuicksignPlotLinkResponseSchema,
	QuicksignProjectSchema,
	QuicksignSetQuoteSignersSchema,
	QuicksignSetWitnessesSchema,
	SetQuicksignSigningModeSchema,
} from "./quicksign.schema.js"

export const quicksignContract = {
	list: oc
		.route({
			method: "GET",
			path: "/quicksign",
			summary: "List QuickSign projects for the authenticated ENP",
			tags: ["QuickSign"],
		})
		.output(z.array(QuicksignProjectSchema)),

	listInPersonSessions: oc
		.route({
			method: "GET",
			path: "/quicksign/in-person-sessions",
			summary: "List resumable in-person (IEN) QuickSign sessions for the appointments hub",
			tags: ["QuickSign"],
		})
		.output(z.array(QuicksignProjectSchema)),

	cancelInPersonSession: oc
		.route({
			method: "DELETE",
			path: "/quicksign/{id}/in-person-session",
			summary: "Cancel an in-person QuickSign session that is not notarized yet",
			tags: ["QuickSign"],
		})
		.input(
			QuicksignIdSchema.extend({
				reason: z.string().trim().min(1).max(2000),
				reasonCode: z.string().trim().min(1).max(100),
			})
		)
		.output(z.object({ id: z.string(), status: z.literal("cancelled") })),

	get: oc
		.route({
			method: "GET",
			path: "/quicksign/{id}",
			summary: "Get QuickSign project by ID",
			tags: ["QuickSign"],
		})
		.input(QuicksignIdSchema)
		.output(QuicksignProjectSchema),

	/** Step 1 — create DB row and DOCONCHAIN project from an uploaded `qs_original` file (D2). */
	create: oc
		.route({
			method: "POST",
			path: "/quicksign",
			summary: "Create QuickSign project (upload + DOCONCHAIN project)",
			tags: ["QuickSign"],
		})
		.input(CreateQuicksignProjectSchema)
		.output(QuicksignProjectSchema),

	/** Step 2 — register client signer; triggers DOCONCHAIN invite email when configured. */
	addSigner: oc
		.route({
			method: "POST",
			path: "/quicksign/{id}/signers",
			summary: "Add signer to QuickSign project",
			tags: ["QuickSign"],
		})
		.input(QuicksignAddSignerSchema)
		.output(QuicksignProjectSchema),

	/** Replace quote-driven signers (extra clients, extra ENPs, witnesses) for IEN plotting. */
	setQuoteSigners: oc
		.route({
			method: "PUT",
			path: "/quicksign/{id}/quote-signers",
			summary: "Set quote signers on a QuickSign project",
			tags: ["QuickSign"],
		})
		.input(QuicksignSetQuoteSignersSchema)
		.output(QuicksignProjectSchema),

	/** @deprecated Use `setQuoteSigners` — same handler, legacy path. */
	setWitnesses: oc
		.route({
			method: "PUT",
			path: "/quicksign/{id}/witnesses",
			summary: "Set witness signers on a QuickSign project",
			tags: ["QuickSign"],
		})
		.input(QuicksignSetWitnessesSchema)
		.output(QuicksignProjectSchema),

	setSigningMode: oc
		.route({
			method: "PATCH",
			path: "/quicksign/{id}/signing-mode",
			summary: "Set whether the QuickSign document is live or pre-signed",
			tags: ["QuickSign"],
		})
		.input(SetQuicksignSigningModeSchema)
		.output(QuicksignProjectSchema),

	/** Retry DOCONCHAIN project creation with the same uploaded file (no re-upload). */
	retryDcProject: oc
		.route({
			method: "POST",
			path: "/quicksign/{id}/retry-dc",
			summary: "Retry DOCONCHAIN project creation",
			tags: ["QuickSign"],
		})
		.input(QuicksignIdSchema)
		.output(QuicksignProjectSchema),

	/** IEN pre-signed: create DocOnChain project with notarial seal (viewer flow, no live signing). */
	applyPresignedSeal: oc
		.route({
			method: "POST",
			path: "/quicksign/{id}/apply-presigned-seal",
			summary: "Apply DocOnChain notarial seal and certificate for a pre-signed document",
			tags: ["QuickSign"],
		})
		.input(QuicksignIdSchema)
		.output(QuicksignApplyPresignedSealResponseSchema),

	recordIenAttestation: oc
		.route({
			method: "POST",
			path: "/quicksign/{id}/ien-attestation",
			summary: "IEN: ENP acknowledges the notarial certification before sending signing links",
			tags: ["QuickSign"],
		})
		.input(RecordQuicksignIenAttestationSchema)
		.output(ListIenAttestationsResponseSchema),

	listIenAttestations: oc
		.route({
			method: "GET",
			path: "/quicksign/{id}/ien-attestations",
			summary: "IEN: list recorded checkbox acknowledgments for a QuickSign project",
			tags: ["QuickSign"],
		})
		.input(ListQuicksignIenAttestationsSchema)
		.output(ListIenAttestationsResponseSchema),

	/**
	 * IEN document-review QuickSign: recreate a fresh DocOnChain draft project and sync signers
	 * before plotting (avoids opening the principal signing UI with the black sidebar).
	 */
	initiateSigningProject: oc
		.route({
			method: "POST",
			path: "/quicksign/{id}/initiate-signing",
			summary: "Initiate DocOnChain signing project for IEN QuickSign plotting",
			tags: ["QuickSign"],
		})
		.input(QuicksignIdSchema)
		.output(QuicksignProjectSchema),

	/** Open DocOnChain field editor before finalize (IEN document-review QuickSign). */
	generatePlotLink: oc
		.route({
			method: "POST",
			path: "/quicksign/{id}/plot-link",
			summary: "Generate DocOnChain plot link for a QuickSign project",
			tags: ["QuickSign"],
		})
		.input(QuicksignIdSchema)
		.output(QuicksignPlotLinkResponseSchema),

	markPlotComplete: oc
		.route({
			method: "POST",
			path: "/quicksign/{id}/plot-complete",
			summary: "Confirm signature fields were plotted on a QuickSign project",
			tags: ["QuickSign"],
		})
		.input(QuicksignIdSchema)
		.output(QuicksignPlotCompleteResponseSchema),

	/** Step 4 — book `kind=quicksign` appointment and link it to the project. */
	finalize: oc
		.route({
			method: "POST",
			path: "/quicksign/{id}/finalize",
			summary: "Create QuickSign appointment session",
			tags: ["QuickSign"],
		})
		.input(QuicksignFinalizeSchema)
		.output(QuicksignFinalizeResponseSchema),
}

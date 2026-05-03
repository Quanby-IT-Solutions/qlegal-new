import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateQuicksignProjectSchema,
	QuicksignAddSignerSchema,
	QuicksignFinalizeResponseSchema,
	QuicksignFinalizeSchema,
	QuicksignIdSchema,
	QuicksignPlotLinkResponseSchema,
	QuicksignProjectSchema,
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

	/** Step 3a — short plotter link (do not follow redirects server-side). */
	getPlotLink: oc
		.route({
			method: "POST",
			path: "/quicksign/{id}/plot-link",
			summary: "Get DOCONCHAIN plotter short link",
			tags: ["QuickSign"],
		})
		.input(QuicksignIdSchema)
		.output(QuicksignPlotLinkResponseSchema),

	/** Step 3b — ENP confirms plotting finished (recovery when popup blocked). */
	completePlotting: oc
		.route({
			method: "POST",
			path: "/quicksign/{id}/plotting/complete",
			summary: "Mark field plotting complete",
			tags: ["QuickSign"],
		})
		.input(QuicksignIdSchema)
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

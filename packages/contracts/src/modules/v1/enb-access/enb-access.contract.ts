import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	EnbAccessRequestSchema,
	EnbEntryLookupResultSchema,
	GrantedEnbScopedEntrySchema,
	LookupEnbEntryForAccessSchema,
	SubmitVirtualEnbAccessRequestSchema,
	ViewGrantedEnbInputSchema,
	ViewGrantedEnbResultSchema,
} from "../registry/enb-compliance.schema.js"
import { CtcRequestIdSchema } from "../signed/signed.schema.js"

/**
 * ENA (Electronic Notary Administrator) ENB inspect/copy requests to an ENP.
 * Payment endpoints removed — administrative requests are cash / fee-waived.
 * CTC stays on Signed (`ctc_request`); do not use these routes for CTC.
 */
export const enbAccessContract = {
	lookupEntry: oc
		.route({
			method: "POST",
			path: "/enb-access/lookup-entry",
			summary: "ENA: look up an ENB entry before submitting an inspect/copy request to an ENP",
			tags: ["ENB Access"],
		})
		.input(LookupEnbEntryForAccessSchema)
		.output(EnbEntryLookupResultSchema),

	submitVirtualRequest: oc
		.route({
			method: "POST",
			path: "/enb-access/virtual-request",
			summary: "ENA: request to inspect or copy ENB entries; ENP grants or refuses",
			tags: ["ENB Access"],
		})
		.input(SubmitVirtualEnbAccessRequestSchema)
		.output(EnbAccessRequestSchema),

	listMyRequests: oc
		.route({
			method: "GET",
			path: "/enb-access/my-requests",
			summary: "ENA: list ENB inspect/copy requests submitted by the current administrator",
			tags: ["ENB Access"],
		})
		.output(z.array(EnbAccessRequestSchema)),

	viewGrantedEntry: oc
		.route({
			method: "GET",
			path: "/enb-access/{requestId}/granted-entry",
			summary: "ENA: view the scoped ENB entry for a granted access request",
			tags: ["ENB Access"],
		})
		.input(CtcRequestIdSchema)
		.output(GrantedEnbScopedEntrySchema),

	viewGrantedEnb: oc
		.route({
			method: "GET",
			path: "/enb-access/granted/{requestId}/entries",
			summary: "ENA: read-only ENB entries after a granted inspect/copy request",
			tags: ["ENB Access"],
		})
		.input(ViewGrantedEnbInputSchema)
		.output(ViewGrantedEnbResultSchema),
}

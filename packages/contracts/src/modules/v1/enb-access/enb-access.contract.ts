import { oc } from "@orpc/contract"
import { z } from "zod"

import { MeetingPaymentBrandsSchema } from "../appointments/appointments.schema.js"
import {
	EnbAccessRequestSchema,
	EnbEntryLookupResultSchema,
	GrantedEnbScopedEntrySchema,
	LookupEnbEntryForAccessSchema,
	SubmitVirtualEnbAccessRequestSchema,
	ViewGrantedEnbInputSchema,
	ViewGrantedEnbResultSchema,
} from "../registry/enb-compliance.schema.js"
import {
	CreateCtcPaymentInputSchema,
	CreateCtcPaymentResultSchema,
	CtcPaymentStatusSchema,
	CtcRequestIdSchema,
} from "../signed/signed.schema.js"

export const enbAccessContract = {
	lookupEntry: oc
		.route({
			method: "POST",
			path: "/enb-access/lookup-entry",
			summary: "Look up an ENB entry before submitting a virtual inspect/copy request",
			tags: ["ENB Access"],
		})
		.input(LookupEnbEntryForAccessSchema)
		.output(EnbEntryLookupResultSchema),

	submitVirtualRequest: oc
		.route({
			method: "POST",
			path: "/enb-access/virtual-request",
			summary: "Virtually request to inspect or copy ENB entries through the ENF",
			tags: ["ENB Access"],
		})
		.input(SubmitVirtualEnbAccessRequestSchema)
		.output(EnbAccessRequestSchema),

	listMyRequests: oc
		.route({
			method: "GET",
			path: "/enb-access/my-requests",
			summary: "List ENB inspect/copy requests submitted by the current user",
			tags: ["ENB Access"],
		})
		.output(z.array(EnbAccessRequestSchema)),

	viewGrantedEntry: oc
		.route({
			method: "GET",
			path: "/enb-access/{requestId}/granted-entry",
			summary: "View the scoped ENB entry for a granted access request",
			tags: ["ENB Access"],
		})
		.input(CtcRequestIdSchema)
		.output(GrantedEnbScopedEntrySchema),

	viewGrantedEnb: oc
		.route({
			method: "GET",
			path: "/enb-access/granted/{requestId}/entries",
			summary: "Read-only ENB entries after a granted virtual inspect/copy request",
			tags: ["ENB Access"],
		})
		.input(ViewGrantedEnbInputSchema)
		.output(ViewGrantedEnbResultSchema),

	getPaymentStatus: oc
		.route({
			method: "GET",
			path: "/enb-access/{requestId}/payment",
			summary: "AltPayNet payment status for an ENB access request",
			tags: ["ENB Access"],
		})
		.input(CtcRequestIdSchema)
		.output(CtcPaymentStatusSchema),

	listPaymentBrands: oc
		.route({
			method: "GET",
			path: "/enb-access/{requestId}/payment-brands",
			summary: "AltPayNet TLPE payment brands for an ENB access request",
			tags: ["ENB Access"],
		})
		.input(CtcRequestIdSchema)
		.output(MeetingPaymentBrandsSchema),

	createPayment: oc
		.route({
			method: "POST",
			path: "/enb-access/{requestId}/payment",
			summary: "Start AltPayNet checkout for an ENB access request",
			tags: ["ENB Access"],
		})
		.input(CreateCtcPaymentInputSchema)
		.output(CreateCtcPaymentResultSchema),

	simulatePayment: oc
		.route({
			method: "POST",
			path: "/enb-access/{requestId}/payment/simulate",
			summary: "Mark ENB access payment as paid in TLPE sandbox (development only)",
			tags: ["ENB Access"],
		})
		.input(CtcRequestIdSchema)
		.output(CtcPaymentStatusSchema),
}

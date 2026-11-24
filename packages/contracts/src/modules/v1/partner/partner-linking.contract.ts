import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	PartnerConnectionSchema,
	PartnerLinkApprovalSchema,
	PartnerLinkConfirmedSchema,
	PartnerLinkConfirmSchema,
	PartnerLinkConsentSchema,
	PartnerLinkCreateSchema,
	PartnerLinkIdSchema,
	PartnerLinkRequestSchema,
} from "./partner-linking.schema.js"

const partner = oc.errors({
	LINK_UNAVAILABLE: { status: 404, message: "Connection request unavailable" },
	LINK_CODE_INVALID: { status: 400, message: "Invalid or expired linking code" },
	LINK_CONFLICT: { status: 409, message: "Disconnect the existing connection before reconnecting" },
	LINK_RECOVERY_EXPIRED: {
		status: 409,
		message: "Credential recovery expired; disconnect and reconnect",
	},
	LINK_IDEMPOTENCY_CONFLICT: {
		status: 409,
		message: "Idempotency key was already used with different input",
	},
})
const api = partner.route({
	tags: ["Partner account linking"],
	spec: (spec) => ({ ...spec, security: [{ apiKeyAuth: [] }] }),
})
const owner = partner.route({ tags: ["Partner account consent"] })
const ok = z.object({ ok: z.literal(true) })

export const partnerLinkingContract = {
	create: api
		.route({
			method: "POST",
			path: "/partner/link-requests",
			summary: "Request consent to link an existing DMS account",
		})
		.input(PartnerLinkCreateSchema)
		.output(PartnerLinkRequestSchema),
	getRequest: api
		.route({
			method: "GET",
			path: "/partner/link-requests/{id}",
			summary: "Read a linking request outcome",
		})
		.input(PartnerLinkIdSchema)
		.output(PartnerLinkRequestSchema),
	confirm: api
		.route({
			method: "POST",
			path: "/partner/link-requests/{id}/confirm",
			summary: "Confirm a consent code",
		})
		.input(PartnerLinkConfirmSchema)
		.output(PartnerLinkConfirmedSchema),
	getConnection: api
		.route({
			method: "GET",
			path: "/partner/connections/{id}",
			summary: "Read an existing account connection",
		})
		.input(PartnerLinkIdSchema)
		.output(PartnerConnectionSchema),
	revoke: api
		.route({
			method: "POST",
			path: "/partner/connections/{id}/revoke",
			summary: "Disconnect an existing account",
		})
		.input(PartnerLinkIdSchema)
		.output(ok),
}
export const partnerLinkConsentContract = {
	getConnection: owner
		.route({
			method: "GET",
			path: "/partner-connect/connections/{id}",
			summary: "Review a connected DMS account",
		})
		.input(PartnerLinkIdSchema)
		.output(PartnerConnectionSchema),
	documentConsent: owner
		.route({
			method: "POST",
			path: "/partner-connect/connections/{id}/documents",
			summary: "Explicitly grant or revoke RMS PDF staging on an existing connection",
		})
		.input(PartnerLinkIdSchema.extend({ enabled: z.boolean() }))
		.output(PartnerConnectionSchema),
	get: owner
		.route({
			method: "GET",
			path: "/partner-connect/link-requests/{id}",
			summary: "Read consent for the signed-in intended client",
		})
		.input(PartnerLinkIdSchema)
		.output(PartnerLinkConsentSchema),
	approve: owner
		.route({
			method: "POST",
			path: "/partner-connect/link-requests/{id}/approve",
			summary: "Approve and show a temporary linking code",
		})
		.input(PartnerLinkIdSchema)
		.output(PartnerLinkApprovalSchema),
	reject: owner
		.route({
			method: "POST",
			path: "/partner-connect/link-requests/{id}/reject",
			summary: "Reject a linking request",
		})
		.input(PartnerLinkIdSchema)
		.output(ok),
	list: owner
		.route({
			method: "GET",
			path: "/partner-connect/connections",
			summary: "List existing-account connections",
		})
		.output(z.object({ items: z.array(PartnerConnectionSchema) })),
	revoke: owner
		.route({
			method: "POST",
			path: "/partner-connect/connections/{id}/revoke",
			summary: "Disconnect a DMS account",
		})
		.input(PartnerLinkIdSchema)
		.output(ok),
}

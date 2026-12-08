import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	PartnerConnectApproveInputSchema,
	PartnerConnectApproveResultSchema,
	PartnerConnectAttributeInputSchema,
	PartnerConnectAttributeResultSchema,
	PartnerConnectAuthorizeInputSchema,
	PartnerConnectAuthorizeResultSchema,
	PartnerConnectListLinksResultSchema,
	PartnerConnectRevokeLinkInputSchema,
	PartnerDocumentIdInputSchema,
	PartnerDocumentSchema,
	PartnerExchangeCodeInputSchema,
	PartnerExchangeCodeResultSchema,
	PartnerHandoffSchema,
	PartnerHandoffSubmitInputSchema,
	PartnerHandoffSubmitResultSchema,
	PartnerHandoffTokenInputSchema,
	PartnerLinkedUserSchema,
	PartnerListUsersInputSchema,
	PartnerListUsersResultSchema,
	PartnerListWebhookDeliveriesInputSchema,
	PartnerListWebhookDeliveriesResultSchema,
	PartnerOkSchema,
	PartnerTestWebhookResultSchema,
	PartnerUserIdInputSchema,
} from "./partner.schema.js"

const apiKeySecurity = [{ apiKeyAuth: [] }]

/** Server-to-server routes for partners (DMS). Auth: integration API key with `notarization` scope. */
export const partnerContract = {
	exchangeCode: oc
		.route({
			method: "POST",
			path: "/partner/oauth/token",
			summary: "Exchange a /connect authorization code for a per-user token",
			tags: ["Partner API"],
			spec: spec => ({ ...spec, security: apiKeySecurity }),
		})
		.input(PartnerExchangeCodeInputSchema)
		.output(PartnerExchangeCodeResultSchema),

	listUsers: oc
		.route({
			method: "GET",
			path: "/partner/users",
			summary: "List QLegal users linked to this partner, with KYC status",
			tags: ["Partner API"],
			spec: spec => ({ ...spec, security: apiKeySecurity }),
		})
		.input(PartnerListUsersInputSchema)
		.output(PartnerListUsersResultSchema),

	getUser: oc
		.route({
			method: "GET",
			path: "/partner/users/{userId}",
			summary: "Get a linked user's role and KYC / liveness status",
			tags: ["Partner API"],
			spec: spec => ({ ...spec, security: apiKeySecurity }),
		})
		.input(PartnerUserIdInputSchema)
		.output(PartnerLinkedUserSchema),

	unlinkUser: oc
		.route({
			method: "POST",
			path: "/partner/users/{userId}/unlink",
			summary: "Revoke this partner's access for a linked user",
			tags: ["Partner API"],
			spec: spec => ({ ...spec, security: apiKeySecurity }),
		})
		.input(PartnerUserIdInputSchema)
		.output(PartnerOkSchema),

	listWebhookDeliveries: oc
		.route({
			method: "GET",
			path: "/partner/webhooks/deliveries",
			summary: "Recent webhook deliveries for this partner",
			tags: ["Partner API"],
			spec: spec => ({ ...spec, security: apiKeySecurity }),
		})
		.input(PartnerListWebhookDeliveriesInputSchema)
		.output(PartnerListWebhookDeliveriesResultSchema),

	testWebhook: oc
		.route({
			method: "POST",
			path: "/partner/webhooks/test",
			summary: "Send a signed partner.ping event to the configured webhook URL",
			tags: ["Partner API"],
			spec: spec => ({ ...spec, security: apiKeySecurity }),
		})
		.output(PartnerTestWebhookResultSchema),

	/** Upload is `POST /partner/documents` (multipart, plain controller); download is `GET /partner/documents/{id}/notarized-file`. */
	getDocument: oc
		.route({
			method: "GET",
			path: "/partner/documents/{id}",
			summary: "Status of a document sent for notarization",
			tags: ["Partner API"],
			spec: spec => ({ ...spec, security: apiKeySecurity }),
		})
		.input(PartnerDocumentIdInputSchema)
		.output(PartnerDocumentSchema),
}

/** Routes used by the QLegal web app `/connect` page and account settings (user session). */
export const partnerConnectContract = {
	prepareRmsUpload: oc
		.route({
			method: "POST",
			path: "/partner-connect/rms-upload",
			summary: "Attach an RMS PDF to the linked client's upload form",
			tags: ["Partner Connect"],
		})
		.input(
			PartnerHandoffTokenInputSchema.extend({
				notaryId: z.string().min(1).optional(),
				clientUserId: z.string().min(1).optional(),
			})
		)
		.output(
			z.object({
				document: z
					.object({
						fileObjectId: z.string(),
						displayName: z.string(),
						sizeBytes: z.number(),
						mimeType: z.string(),
					})
					.nullable(),
				reviewRequestId: z.string().nullable(),
			})
		),
	authorize: oc
		.route({
			method: "GET",
			path: "/partner-connect/authorize",
			summary: "Validate a partner link request and describe it for the consent screen",
			tags: ["Partner Connect"],
		})
		.input(PartnerConnectAuthorizeInputSchema)
		.output(PartnerConnectAuthorizeResultSchema),

	approve: oc
		.route({
			method: "POST",
			path: "/partner-connect/approve",
			summary: "Approve a partner link request; returns the partner redirect URL with a code",
			tags: ["Partner Connect"],
		})
		.input(PartnerConnectApproveInputSchema)
		.output(PartnerConnectApproveResultSchema),

	attribute: oc
		.route({
			method: "POST",
			path: "/partner-connect/attribution",
			summary:
				"Link the signed-in user to the referring partner and push user.registered to its webhook",
			tags: ["Partner Connect"],
		})
		.input(PartnerConnectAttributeInputSchema)
		.output(PartnerConnectAttributeResultSchema),

	listLinks: oc
		.route({
			method: "GET",
			path: "/partner-connect/links",
			summary: "List partner apps connected to the signed-in user",
			tags: ["Partner Connect"],
		})
		.output(PartnerConnectListLinksResultSchema),

	revokeLink: oc
		.route({
			method: "POST",
			path: "/partner-connect/links/{id}/revoke",
			summary: "Disconnect a partner app from the signed-in user",
			tags: ["Partner Connect"],
		})
		.input(PartnerConnectRevokeLinkInputSchema)
		.output(PartnerOkSchema),

	getHandoff: oc
		.route({
			method: "GET",
			path: "/partner-connect/handoffs/{token}",
			summary: "Describe a document a partner sent for notarization",
			tags: ["Partner Connect"],
		})
		.input(PartnerHandoffTokenInputSchema)
		.output(PartnerHandoffSchema),

	submitHandoff: oc
		.route({
			method: "POST",
			path: "/partner-connect/handoffs/{token}/submit",
			summary: "Copy a partner document into the signed-in user's account as a review request",
			tags: ["Partner Connect"],
		})
		.input(PartnerHandoffSubmitInputSchema)
		.output(PartnerHandoffSubmitResultSchema),
}

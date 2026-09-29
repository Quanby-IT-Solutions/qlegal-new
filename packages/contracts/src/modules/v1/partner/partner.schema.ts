import { z } from "zod"

import { IdentityStatusEnum } from "../shared/enums.js"

/** Header carrying the per-user token a partner received from `POST /partner/oauth/token`. */
export const PARTNER_USER_TOKEN_HEADER = "x-qlegal-user-token"

/** Events forwarded to partner webhooks (socket event names with `:` replaced by `.`). */
export const PartnerWebhookEventEnum = z.enum([
	"document-review.open",
	"document-review.pending",
	"document-review.updated",
	"appointments.pending",
	"appointments.updated",
	"appointments.payment-updated",
	"appointments.meeting-document-added",
	"appointments.meeting-document-removed",
	"session.meeting-signing-updated",
	"session.enb-signing",
	"wallet.topup-updated",
	/** QLegal user created from a partner referral; payload carries `user` + `userToken`. */
	"user.registered",
	/** Linked user's KYC identity status changed; payload carries `user`. */
	"user.identity-updated",
	"partner.ping",
])

export type PartnerWebhookEvent = z.infer<typeof PartnerWebhookEventEnum>

export const PartnerUserRoleEnum = z.enum([
	"client",
	"enp",
	"secretary",
	"sub_org_admin",
	"admin",
	"super_admin",
	"warehouse",
	"accounting",
	"sales",
	"none",
])

export const PartnerLinkedUserSchema = z.object({
	userId: z.string(),
	email: z.string().email(),
	name: z.string(),
	role: PartnerUserRoleEnum,
	identityStatus: IdentityStatusEnum,
	identityVerifiedAt: z.string().nullable(),
	identityLastExpiredAt: z.string().nullable(),
	/** ISO date (Asia/Manila) of the latest successful daily liveness, when known. */
	dailyLivenessValidForDate: z.string().nullable(),
	dailyLivenessComplete: z.boolean(),
	linkedAt: z.string(),
	lastUsedAt: z.string().nullable(),
})

export type PartnerLinkedUser = z.infer<typeof PartnerLinkedUserSchema>

// ── Partner (API key) routes ───────────────────────────────────────────────

export const PartnerExchangeCodeInputSchema = z.object({
	code: z.string().min(1),
	/** Must equal the `redirect_uri` used on `/connect`. */
	redirectUri: z.string().url(),
})

export const PartnerExchangeCodeResultSchema = z.object({
	/** Send as the `X-Qlegal-User-Token` header together with the partner API key. */
	userToken: z.string().min(16),
	user: PartnerLinkedUserSchema,
})

export const PartnerListUsersInputSchema = z
	.object({
		page: z.coerce.number().int().min(0).default(0),
		limit: z.coerce.number().int().min(1).max(100).default(50),
	})
	.optional()
	.default({ page: 0, limit: 50 })

export const PartnerListUsersResultSchema = z.object({
	items: z.array(PartnerLinkedUserSchema),
	total: z.number().int().nonnegative(),
	page: z.number().int().nonnegative(),
	limit: z.number().int().positive(),
})

export const PartnerUserIdInputSchema = z.object({
	userId: z.string().min(1),
})

export const PartnerOkSchema = z.object({ ok: z.literal(true) })

export const PartnerWebhookDeliveryStatusEnum = z.enum(["pending", "succeeded", "failed"])

export const PartnerWebhookDeliverySchema = z.object({
	id: z.string(),
	event: z.string(),
	userId: z.string().nullable(),
	status: PartnerWebhookDeliveryStatusEnum,
	attempts: z.number().int().nonnegative(),
	lastStatusCode: z.number().int().nullable(),
	lastError: z.string().nullable(),
	nextAttemptAt: z.string(),
	deliveredAt: z.string().nullable(),
	createdAt: z.string(),
})

export const PartnerListWebhookDeliveriesInputSchema = z
	.object({
		limit: z.coerce.number().int().min(1).max(100).default(50),
		status: PartnerWebhookDeliveryStatusEnum.optional(),
	})
	.optional()
	.default({ limit: 50 })

export const PartnerListWebhookDeliveriesResultSchema = z.object({
	items: z.array(PartnerWebhookDeliverySchema),
})

export const PartnerTestWebhookResultSchema = z.object({
	deliveryId: z.string(),
})

// ── Partner connect (signed-in QLegal user) routes ─────────────────────────

export const PartnerConnectAuthorizeInputSchema = z.object({
	clientId: z.string().min(1),
	redirectUri: z.string().url(),
})

export const PartnerConnectAuthorizeResultSchema = z.object({
	clientId: z.string(),
	partnerName: z.string(),
	redirectUri: z.string(),
	alreadyLinked: z.boolean(),
	user: z.object({
		email: z.string().email(),
		name: z.string(),
		identityStatus: IdentityStatusEnum,
	}),
})

export const PartnerConnectApproveInputSchema = z.object({
	clientId: z.string().min(1),
	redirectUri: z.string().url(),
	/** Opaque partner value echoed back on the redirect (CSRF protection on the partner side). */
	state: z.string().max(500).optional(),
})

export const PartnerConnectApproveResultSchema = z.object({
	/** Full redirect URL including `code` and `state`; navigate the browser to it. */
	redirectTo: z.string().url(),
})

export const PartnerConnectLinkSchema = z.object({
	id: z.string(),
	partnerName: z.string(),
	clientId: z.string(),
	linkedAt: z.string(),
	lastUsedAt: z.string().nullable(),
})

export const PartnerConnectListLinksResultSchema = z.object({
	items: z.array(PartnerConnectLinkSchema),
})

export const PartnerConnectAttributeInputSchema = z.object({
	/** Partner client id from the referral link (`/register?partner=<clientId>`). */
	clientId: z.string().min(1).max(100),
})

export const PartnerConnectAttributeResultSchema = z.object({
	partnerName: z.string(),
	/** False when the user was already linked to this partner (no new push is sent). */
	created: z.boolean(),
})

export const PartnerConnectRevokeLinkInputSchema = z.object({
	id: z.string().min(1),
})

export type PartnerExchangeCodeInput = z.infer<typeof PartnerExchangeCodeInputSchema>
export type PartnerExchangeCodeResult = z.infer<typeof PartnerExchangeCodeResultSchema>
export type PartnerListUsersInput = z.infer<typeof PartnerListUsersInputSchema>
export type PartnerListUsersResult = z.infer<typeof PartnerListUsersResultSchema>
export type PartnerWebhookDelivery = z.infer<typeof PartnerWebhookDeliverySchema>
export type PartnerListWebhookDeliveriesInput = z.infer<
	typeof PartnerListWebhookDeliveriesInputSchema
>
export type PartnerConnectAuthorizeInput = z.infer<typeof PartnerConnectAuthorizeInputSchema>
export type PartnerConnectAuthorizeResult = z.infer<typeof PartnerConnectAuthorizeResultSchema>
export type PartnerConnectApproveInput = z.infer<typeof PartnerConnectApproveInputSchema>
export type PartnerConnectApproveResult = z.infer<typeof PartnerConnectApproveResultSchema>
export type PartnerConnectLink = z.infer<typeof PartnerConnectLinkSchema>
export type PartnerConnectAttributeResult = z.infer<typeof PartnerConnectAttributeResultSchema>

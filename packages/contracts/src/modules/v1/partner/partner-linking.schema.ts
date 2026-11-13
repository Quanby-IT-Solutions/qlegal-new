import { z } from "zod"

const externalId = z.string().trim().min(1).max(200)
export const PartnerLinkIdSchema = z.object({ id: z.string().uuid() })
export const PartnerLinkCreateSchema = z.object({
	externalOrganizationId: externalId,
	externalUserId: externalId,
	externalUserName: z.string().trim().min(1).max(200),
	externalUserEmail: z.string().trim().email().max(254),
	externalActorId: externalId,
	nphEmail: z
		.string()
		.trim()
		.email()
		.max(254)
		.transform((value) => value.toLowerCase()),
	idempotencyKey: z.string().uuid(),
})
export const PartnerLinkRequestSchema = z.object({
	id: z.string().uuid(),
	status: z.enum(["pending", "approved", "confirmed", "rejected", "locked", "expired"]),
	consentUrl: z.string().url(),
	expiresAt: z.string().datetime(),
	connectionId: z.string().nullable(),
})
export const PartnerLinkConsentSchema = PartnerLinkRequestSchema.extend({
	partnerName: z.string(),
	externalOrganizationId: z.string(),
	externalUserId: z.string(),
	externalUserName: z.string(),
	externalUserEmail: z.string(),
	nphUser: z.object({ id: z.string(), name: z.string(), email: z.string().email() }),
	capabilities: z.array(z.enum(["connection:read", "documents:stage"])),
})
export const PartnerLinkApprovalSchema = z.object({
	code: z.string().length(10),
	expiresAt: z.string().datetime(),
})
export const PartnerLinkConfirmSchema = PartnerLinkIdSchema.extend({
	code: z
		.string()
		.trim()
		.min(1)
		.max(64)
		.transform((value) => value.toUpperCase()),
	idempotencyKey: z.string().uuid(),
})
export const PartnerConnectionSchema = z.object({
	id: z.string(),
	partnerName: z.string(),
	externalOrganizationId: z.string(),
	externalUserId: z.string(),
	externalUserName: z.string(),
	externalUserEmail: z.string(),
	nphUser: z.object({ id: z.string(), name: z.string(), email: z.string().email() }),
	status: z.enum(["connected", "revoked", "unavailable"]),
	linkedAt: z.string().datetime(),
	revokedAt: z.string().datetime().nullable(),
	capabilities: z.array(z.enum(["connection:read", "documents:stage"])),
})
export const PartnerLinkConfirmedSchema = z.object({
	connection: PartnerConnectionSchema,
	userToken: z.string().min(16),
	recoveryExpiresAt: z.string().datetime(),
})
export type PartnerLinkCreate = z.infer<typeof PartnerLinkCreateSchema>
export type PartnerLinkConfirm = z.infer<typeof PartnerLinkConfirmSchema>
export type PartnerLinkConsent = z.infer<typeof PartnerLinkConsentSchema>
export type PartnerLinkApproval = z.infer<typeof PartnerLinkApprovalSchema>
export type PartnerConnection = z.infer<typeof PartnerConnectionSchema>
export type PartnerLinkConfirmed = z.infer<typeof PartnerLinkConfirmedSchema>

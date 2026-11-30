import { z } from "zod"

/** T-014: clients of an enterprise (members and email invites). */
export const EnterpriseClientStatusSchema = z.enum(["joined", "pending", "expired", "revoked"])

export const EnterpriseClientSchema = z.object({
	/** Invite id, or `member:{userId}` for a member with no invite row. */
	id: z.string(),
	enterpriseId: z.string(),
	email: z.string(),
	name: z.string().nullable(),
	status: EnterpriseClientStatusSchema,
	userId: z.string().nullable(),
	invitedByName: z.string().nullable(),
	createdAt: z.string(),
	acceptedAt: z.string().nullable(),
	expiresAt: z.string().nullable(),
	revokedAt: z.string().nullable(),
})

export const InviteEnterpriseClientSchema = z.object({
	id: z.string().trim().min(1),
	email: z.string().trim().email(),
	name: z.string().trim().max(200).optional(),
})

export const EnterpriseClientInviteIdSchema = z.object({
	inviteId: z.string().trim().min(1),
})

export const RemoveEnterpriseClientSchema = z.object({
	id: z.string().trim().min(1),
	userId: z.string().trim().min(1),
})

export const EnterpriseClientJoinLinkInputSchema = z.object({
	id: z.string().trim().min(1),
	/** Replace the current token; the old QR and URL stop working. */
	rotate: z.boolean().optional(),
})

export const EnterpriseClientJoinLinkSchema = z.object({
	enterpriseId: z.string(),
	enterpriseName: z.string(),
	inviteUrl: z.string(),
})

export const EnterpriseClientMutationResultSchema = z.object({
	ok: z.literal(true),
	email: z.string().optional(),
})

/** T-014: in-flight pool jobs between a child subtree and its parent's clients. */
export const EnterpriseInFlightSchema = z.object({
	appointments: z.number().int().nonnegative(),
	reviews: z.number().int().nonnegative(),
})

export const EnterpriseLinkImpactInputSchema = z.object({
	id: z.string().trim().min(1),
	/** Proposed parent; omit or null for root (unlink). */
	parentId: z.string().trim().min(1).nullable().optional(),
})

export const EnterpriseLinkImpactSchema = z.object({
	childId: z.string(),
	childName: z.string(),
	parentId: z.string().nullable(),
	parentName: z.string().nullable(),
	currentParentId: z.string().nullable(),
	currentParentName: z.string().nullable(),
	/** Clients of the (new or current) parent who gain or lose the child's notaries. */
	clientCount: z.number().int().nonnegative(),
	/** Active notaries in the child's subtree. */
	notaryCount: z.number().int().nonnegative(),
	/** In-flight `enterprise_pool` jobs with the current parent (unlink only). */
	inFlight: EnterpriseInFlightSchema,
	/** Server-side validity: cycle, depth, status. */
	allowed: z.boolean(),
	reason: z.string().nullable(),
})

export const EnterpriseUnlinkSchema = z.object({
	id: z.string().trim().min(1),
})

export const EnterpriseUnlinkResultSchema = z.object({
	ok: z.literal(true),
	inFlight: EnterpriseInFlightSchema,
})

export const EnterpriseLinkInviteStatusSchema = z.enum([
	"pending",
	"accepted",
	"declined",
	"cancelled",
	"expired",
])

export const EnterpriseLinkInviteSchema = z.object({
	id: z.string(),
	parentId: z.string(),
	parentName: z.string(),
	childId: z.string().nullable(),
	childName: z.string().nullable(),
	inviteeEmail: z.string(),
	status: EnterpriseLinkInviteStatusSchema,
	expiresAt: z.string(),
	createdAt: z.string(),
	decidedAt: z.string().nullable(),
})

export const CreateEnterpriseLinkInviteSchema = z.object({
	parentId: z.string().trim().min(1),
	email: z.string().trim().email(),
})

export const EnterpriseLinkInviteIdSchema = z.object({
	inviteId: z.string().trim().min(1),
})

export const EnterpriseLinkTokenSchema = z.object({
	token: z.string().trim().min(8).max(200),
})

export const EnterpriseLinkInviteResolveSchema = z.object({
	parentName: z.string(),
	status: EnterpriseLinkInviteStatusSchema,
	expiresAt: z.string(),
	/** The signed-in caller's root enterprise that would be linked, when they own one. */
	childId: z.string().nullable(),
	childName: z.string().nullable(),
	/** True when the signed-in caller is the invited email and owns a root enterprise. */
	canAccept: z.boolean(),
	/** Why the caller can't accept (wrong account, not a root, expired...). */
	reason: z.string().nullable(),
})

export const EnterpriseLinkDecisionResultSchema = z.object({
	ok: z.literal(true),
	parentName: z.string(),
	childName: z.string().nullable(),
})

/** T-014: enterprise admin booking list (`/admin/bookings`). */
export const EnterpriseBookingSchema = z.object({
	id: z.string(),
	clientName: z.string(),
	/** Only when the client belongs to the caller's own enterprise tree; never for a department admin. */
	clientEmail: z.string().nullable(),
	notaryName: z.string(),
	scheduledAt: z.string(),
	status: z.string(),
	type: z.string().nullable(),
	/** The client's enterprise (company), when the booking is in a firm workspace. */
	companyName: z.string().nullable(),
	/** The notary's enterprise. */
	notaryEnterpriseName: z.string().nullable(),
	pool: z.boolean(),
})

export const ListEnterpriseBookingsInputSchema = z.object({
	filter: z.enum(["all", "in_progress", "completed"]).optional(),
})

export const EnterpriseBookingListSchema = z.object({
	/** True when the caller sees only their notaries' pool bookings (department view). */
	departmentView: z.boolean(),
	parentName: z.string().nullable(),
	items: z.array(EnterpriseBookingSchema),
})

export type EnterpriseClient = z.infer<typeof EnterpriseClientSchema>
export type EnterpriseClientStatus = z.infer<typeof EnterpriseClientStatusSchema>
export type EnterpriseClientJoinLink = z.infer<typeof EnterpriseClientJoinLinkSchema>
export type EnterpriseLinkImpact = z.infer<typeof EnterpriseLinkImpactSchema>
export type EnterpriseInFlight = z.infer<typeof EnterpriseInFlightSchema>
export type EnterpriseLinkInvite = z.infer<typeof EnterpriseLinkInviteSchema>
export type EnterpriseLinkInviteResolve = z.infer<typeof EnterpriseLinkInviteResolveSchema>
export type EnterpriseBooking = z.infer<typeof EnterpriseBookingSchema>
export type EnterpriseBookingList = z.infer<typeof EnterpriseBookingListSchema>

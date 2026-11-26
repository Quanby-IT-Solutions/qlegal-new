import { z } from "zod"

export const EnterpriseStatusSchema = z.enum(["active", "suspended", "archived"])

export const EnterpriseTagSchema = z.enum(["department", "client", "partner", "company"])

export const EnterpriseSchema = z.object({
	id: z.string(),
	parentId: z.string().nullable(),
	path: z.string(),
	depth: z.number().int().nonnegative(),
	name: z.string(),
	address: z.string().nullable(),
	tag: EnterpriseTagSchema.nullable(),
	status: EnterpriseStatusSchema,
	adminUserId: z.string().nullable(),
	adminName: z.string().nullable(),
	adminEmail: z.string().nullable(),
	adminInvitePending: z.boolean(),
	directEnpCount: z.number().int().nonnegative(),
	childCount: z.number().int().nonnegative(),
	/** T-014: active ENPs in this enterprise and its active sub-enterprises (the ENP pool). */
	poolEnpCount: z.number().int().nonnegative().optional(),
	vaultLinked: z.boolean(),
	createdAt: z.string(),
})

export const EnterpriseListSchema = z.array(EnterpriseSchema)

/** ~2MB binary, base64-encoded. */
const ENTERPRISE_LOGO_BASE64_MAX = 2_800_000

export const EnterpriseLogoUploadSchema = z.object({
	fileName: z.string().trim().min(1).max(255),
	mime: z.enum(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]),
	contentBase64: z.string().trim().min(1).max(ENTERPRISE_LOGO_BASE64_MAX),
})

export const CreateEnterpriseSchema = z.object({
	name: z.string().trim().min(1).max(255),
	address: z.string().trim().min(1).max(500),
	tag: EnterpriseTagSchema,
	adminName: z.string().trim().min(1).max(255),
	adminEmail: z.string().trim().email(),
	parentId: z.string().trim().min(1).nullable().optional(),
	logo: EnterpriseLogoUploadSchema.optional(),
})

export const CreateEnterpriseResultSchema = EnterpriseSchema.extend({
	inviteEmail: z.string().email(),
	logoSaved: z.boolean(),
})

export const EnterpriseIdSchema = z.object({
	id: z.string().trim().min(1),
})

export const MoveEnterpriseSchema = z.object({
	id: z.string().trim().min(1),
	parentId: z.string().trim().min(1).nullable(),
})

export const SetEnterpriseStatusSchema = z.object({
	id: z.string().trim().min(1),
	status: EnterpriseStatusSchema,
})

export const EnterpriseMutationResultSchema = z.object({
	ok: z.literal(true),
	removed: z.boolean().optional(),
})

export const ResendEnterpriseAdminInviteResultSchema = z.object({
	ok: z.literal(true),
	inviteEmail: z.string().email(),
})

export const EnterpriseMemberSchema = z.object({
	userId: z.string(),
	name: z.string(),
	email: z.string(),
})

export const TransferEnterpriseMemberSchema = z.object({
	id: z.string().trim().min(1),
	email: z.string().trim().email(),
	/** Platform admin only: confirm moving an ENP out of another enterprise (F3). */
	confirmMoveFromOtherEnterprise: z.boolean().optional(),
	/** Enterprise admin: email the ENP a consent link instead of moving them (F3). */
	sendConsentInvite: z.boolean().optional(),
})

export const RemoveEnterpriseMemberSchema = z.object({
	id: z.string().trim().min(1),
	email: z.string().trim().email(),
})

/**
 * T-014 F3. `assigned`: moved now. `consent_required`: the ENP is in another enterprise and an
 * enterprise admin must send a consent invite (call again with `sendConsentInvite`).
 * `consent_sent`: the ENP got the `/join/enterprise/{token}` link and moves only after accepting.
 * `confirm_required`: a platform admin must confirm (`confirmMoveFromOtherEnterprise`).
 */
export const TransferEnterpriseMemberResultSchema = z.object({
	ok: z.literal(true),
	outcome: z.enum(["assigned", "consent_required", "consent_sent", "confirm_required"]),
	/** The ENP's current enterprise when it differs from the target. */
	currentEnterpriseName: z.string().nullable(),
})

export const EnterpriseEnpInviteSchema = z.object({
	enterpriseId: z.string(),
	name: z.string(),
	token: z.string(),
	inviteUrl: z.string(),
})

/** T-014 F3: one-time transfer consent link state, as seen on `/join/enterprise/{token}`. */
export const EnterpriseEnpTransferConsentStateSchema = z.enum([
	"pending",
	"expired",
	"used",
	"revoked",
])

export const EnterpriseEnpInviteResolveSchema = z.object({
	name: z.string(),
	status: EnterpriseStatusSchema,
	/** T-014 F3: the signed-in ENP's current enterprise, when it is another one. */
	currentEnterpriseName: z.string().nullable().optional(),
	/**
	 * T-014 F3: set when the token is a one-time transfer consent (not the standing join link).
	 * `forThisAccount` is null when signed out; `inviteEmail` is only returned to a signed-in viewer.
	 */
	consent: z
		.object({
			state: EnterpriseEnpTransferConsentStateSchema,
			forThisAccount: z.boolean().nullable(),
			inviteEmail: z.string().nullable(),
			expiresAt: z.string(),
		})
		.nullable()
		.optional(),
})

export const EnterpriseEnpInviteTokenSchema = z.object({
	token: z.string().trim().min(1),
})

export const ClaimEnterpriseEnpInviteResultSchema = z.object({
	ok: z.literal(true),
	enterpriseName: z.string(),
})

export type Enterprise = z.infer<typeof EnterpriseSchema>
export type CreateEnterpriseInput = z.infer<typeof CreateEnterpriseSchema>
export type CreateEnterpriseResult = z.infer<typeof CreateEnterpriseResultSchema>
export type MoveEnterpriseInput = z.infer<typeof MoveEnterpriseSchema>
export type SetEnterpriseStatusInput = z.infer<typeof SetEnterpriseStatusSchema>
export type EnterpriseMember = z.infer<typeof EnterpriseMemberSchema>
export type TransferEnterpriseMemberInput = z.infer<typeof TransferEnterpriseMemberSchema>
export type TransferEnterpriseMemberResult = z.infer<typeof TransferEnterpriseMemberResultSchema>
export type EnterpriseEnpInvite = z.infer<typeof EnterpriseEnpInviteSchema>
export type EnterpriseEnpInviteResolve = z.infer<typeof EnterpriseEnpInviteResolveSchema>
export type EnterpriseEnpTransferConsentState = z.infer<
	typeof EnterpriseEnpTransferConsentStateSchema
>
export type ClaimEnterpriseEnpInviteResult = z.infer<typeof ClaimEnterpriseEnpInviteResultSchema>

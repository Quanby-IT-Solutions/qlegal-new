import { z } from "zod"

export const FirmClientInviteTokenParamSchema = z.object({
	token: z.string().min(8).max(200),
})

export const FirmClientInviteKindSchema = z.enum(["email", "qr"])

export const FirmClientInviteResolveSchema = z.object({
	token: z.string(),
	kind: FirmClientInviteKindSchema,
	email: z.string().email().nullable(),
	orgName: z.string(),
	photoUrl: z.string().nullable(),
})

export const FirmClientInviteAcceptSchema = z.object({
	token: z.string().min(8).max(200),
	firstName: z.string().min(1).max(100),
	lastName: z.string().min(1).max(100),
	email: z.string().email(),
})

export const FirmClientInviteAcceptStatusSchema = z.enum([
	"joined",
	"check_email",
	"sign_in_required",
])

export const FirmClientInviteAcceptResultSchema = z.object({
	ok: z.literal(true),
	/** `joined` only for a signed-in caller's own account; anonymous submits never attach one. */
	status: FirmClientInviteAcceptStatusSchema,
	message: z.string(),
	orgName: z.string(),
})

export const FirmClientJoinLinkSchema = z.object({
	inviteUrl: z.string().url(),
	orgName: z.string(),
})

export const FirmClientLeaveOrganizationResultSchema = z.object({
	ok: z.literal(true),
	orgName: z.string().nullable(),
})

export type FirmClientInviteKind = z.infer<typeof FirmClientInviteKindSchema>
export type FirmClientInviteResolve = z.infer<typeof FirmClientInviteResolveSchema>
export type FirmClientInviteAccept = z.infer<typeof FirmClientInviteAcceptSchema>
export type FirmClientInviteAcceptResult = z.infer<typeof FirmClientInviteAcceptResultSchema>
export type FirmClientJoinLink = z.infer<typeof FirmClientJoinLinkSchema>
export type FirmClientLeaveOrganizationResult = z.infer<
	typeof FirmClientLeaveOrganizationResultSchema
>

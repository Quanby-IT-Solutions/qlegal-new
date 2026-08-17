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
	needsPassword: z.boolean(),
})

export const FirmClientInviteAcceptSchema = z.object({
	token: z.string().min(8).max(200),
	email: z.string().email().optional(),
	password: z.string().min(8).max(128).optional(),
	name: z.string().min(1).max(255).optional(),
})

export const FirmClientInviteAcceptResultSchema = z.object({
	ok: z.literal(true),
	message: z.string(),
})

export const FirmClientJoinLinkSchema = z.object({
	inviteUrl: z.string().url(),
	orgName: z.string(),
})

export type FirmClientInviteKind = z.infer<typeof FirmClientInviteKindSchema>
export type FirmClientInviteResolve = z.infer<typeof FirmClientInviteResolveSchema>
export type FirmClientInviteAccept = z.infer<typeof FirmClientInviteAcceptSchema>
export type FirmClientInviteAcceptResult = z.infer<typeof FirmClientInviteAcceptResultSchema>
export type FirmClientJoinLink = z.infer<typeof FirmClientJoinLinkSchema>

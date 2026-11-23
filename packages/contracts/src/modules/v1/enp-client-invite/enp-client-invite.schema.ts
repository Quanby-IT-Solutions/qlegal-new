import { z } from "zod"

export const EnpClientInviteTokenParamSchema = z.object({
	token: z.string().min(8).max(200),
})

export const EnpClientJoinLinkSchema = z.object({
	inviteUrl: z.string().url(),
	enpDisplayName: z.string().min(1),
})

export const EnpClientInviteResolveSchema = z.object({
	token: z.string(),
	enpId: z.string().min(1),
	enpDisplayName: z.string().min(1),
	photoUrl: z.string().nullable(),
})

export const EnpClientInviteAcceptSchema = z.object({
	token: z.string().min(8).max(200),
})

export const EnpClientInviteAcceptResultSchema = z.object({
	enpId: z.string().min(1),
	enpDisplayName: z.string().min(1),
	alreadyJoined: z.boolean(),
})

export type EnpClientJoinLink = z.infer<typeof EnpClientJoinLinkSchema>
export type EnpClientInviteResolve = z.infer<typeof EnpClientInviteResolveSchema>
export type EnpClientInviteAccept = z.infer<typeof EnpClientInviteAcceptSchema>
export type EnpClientInviteAcceptResult = z.infer<typeof EnpClientInviteAcceptResultSchema>

import { z } from "zod"

export const SubOrgAdminInviteTokenParamSchema = z.object({
	token: z.string().min(8).max(200),
})

export const SubOrgAdminInviteResolveSchema = z.object({
	token: z.string(),
	email: z.string().email(),
	name: z.string(),
	orgName: z.string(),
})

export const SubOrgAdminInviteAcceptSchema = z.object({
	token: z.string().min(8).max(200),
	password: z.string().min(8).max(128),
})

export const SubOrgAdminInviteAcceptResultSchema = z.object({
	ok: z.literal(true),
	message: z.string(),
})

export type SubOrgAdminInviteResolve = z.infer<typeof SubOrgAdminInviteResolveSchema>
export type SubOrgAdminInviteAccept = z.infer<typeof SubOrgAdminInviteAcceptSchema>
export type SubOrgAdminInviteAcceptResult = z.infer<typeof SubOrgAdminInviteAcceptResultSchema>

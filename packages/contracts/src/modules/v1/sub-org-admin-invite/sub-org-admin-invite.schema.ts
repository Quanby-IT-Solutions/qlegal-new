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

/**
 * Completes a provisioned sub-org admin via normal sign-up (email already reserved, no password yet).
 * T-009 M-A: needs the invite token from the emailed link; it is bound to that email and single-use.
 */
export const SubOrgAdminInviteCompleteSignupSchema = z.object({
	token: z.string().min(8).max(200),
	email: z.string().email().max(255),
	password: z.string().min(8).max(128),
	name: z.string().trim().min(1).max(255).optional(),
})

export type SubOrgAdminInviteResolve = z.infer<typeof SubOrgAdminInviteResolveSchema>
export type SubOrgAdminInviteAccept = z.infer<typeof SubOrgAdminInviteAcceptSchema>
export type SubOrgAdminInviteAcceptResult = z.infer<typeof SubOrgAdminInviteAcceptResultSchema>
export type SubOrgAdminInviteCompleteSignup = z.infer<typeof SubOrgAdminInviteCompleteSignupSchema>

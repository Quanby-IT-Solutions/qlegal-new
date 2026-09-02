import { z } from "zod"

export const DoconchainInviteTokenParamSchema = z.object({
	token: z.string().min(8).max(200),
})

export const DoconchainInviteResolveSchema = z.object({
	token: z.string(),
	subOrganizationUuid: z.string(),
	name: z.string(),
	photoUrl: z.string().nullable(),
	/** Linked QLegal firm sub-org id when invite is provisioned. */
	qlegalSubOrgId: z.string().nullable(),
})

export const DoconchainInviteSubmitSchema = z.object({
	token: z.string().min(8).max(200),
	firstName: z.string().min(1).max(100),
	lastName: z.string().min(1).max(100),
	email: z.string().email().max(255),
})

export const DoconchainInviteSubmitResultSchema = z.object({
	ok: z.literal(true),
	message: z.string(),
	subOrganizationName: z.string(),
})

export type DoconchainInviteResolve = z.infer<typeof DoconchainInviteResolveSchema>
export type DoconchainInviteSubmit = z.infer<typeof DoconchainInviteSubmitSchema>
export type DoconchainInviteSubmitResult = z.infer<typeof DoconchainInviteSubmitResultSchema>

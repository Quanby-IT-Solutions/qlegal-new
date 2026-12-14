import { z } from "zod"

export const PaymongoChildAccountLinkStatusSchema = z.object({
	/** Server has PAYMONGO_SECRET_KEY configured. */
	enabled: z.boolean(),
	/** `invalid`: linked, but PayMongo no longer accepts this child account. */
	status: z.enum(["none", "linked", "invalid"]),
	/** PayMongo child account id (`org_…`). */
	childAccountId: z.string().nullable(),
	tradeName: z.string().nullable(),
	activationStatus: z.string().nullable(),
	linkedAt: z.string().nullable(),
	linkSource: z.enum(["enp", "admin"]).nullable(),
	webhookRegistered: z.boolean(),
	webhookError: z.string().nullable(),
	lastError: z.string().nullable(),
})

export const LinkPaymongoChildAccountInputSchema = z.object({
	childAccountId: z.string().trim().min(1).max(100),
})

export const AdminPaymongoChildAccountsQuerySchema = z
	.object({ searchTerm: z.string().trim().max(100).optional() })
	.optional()

export const PaymongoChildAccountsListSchema = z.object({
	enabled: z.boolean(),
	accounts: z.array(
		z.object({
			id: z.string(),
			tradeName: z.string().nullable(),
			activationStatus: z.string().nullable(),
			linkedEnpUserId: z.string().nullable(),
			linkedEnpName: z.string().nullable(),
		})
	),
})

export const AdminPaymongoChildLinksSchema = z.object({
	enabled: z.boolean(),
	enps: z.array(
		z.object({
			enpUserId: z.string(),
			name: z.string().nullable(),
			email: z.string().nullable(),
			link: PaymongoChildAccountLinkStatusSchema,
		})
	),
})

export const AdminSetPaymongoChildLinkInputSchema = z.object({
	enpUserId: z.string().trim().min(1),
	childAccountId: z.string().trim().min(1).max(100),
})

export const AdminPaymongoChildEnpInputSchema = z.object({
	enpUserId: z.string().trim().min(1),
})

export type PaymongoChildAccountLinkStatus = z.infer<typeof PaymongoChildAccountLinkStatusSchema>
export type LinkPaymongoChildAccountInput = z.infer<typeof LinkPaymongoChildAccountInputSchema>
export type PaymongoChildAccountsList = z.infer<typeof PaymongoChildAccountsListSchema>
export type AdminPaymongoChildLinks = z.infer<typeof AdminPaymongoChildLinksSchema>
export type AdminSetPaymongoChildLinkInput = z.infer<typeof AdminSetPaymongoChildLinkInputSchema>
export type AdminPaymongoChildEnpInput = z.infer<typeof AdminPaymongoChildEnpInputSchema>

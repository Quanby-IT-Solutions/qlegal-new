import { z } from "zod"

/** DocOnChain Enterprise charges one document credit for each project created. */
export const DOCONCHAIN_CREDITS_PER_PROJECT = 1 as const

export const DoconchainCreditUsageMonthSchema = z
	.union([z.literal("all"), z.string().regex(/^\d{4}-\d{2}$/)])
	.optional()

export const DoconchainCreditPoolKindSchema = z.enum(["parent", "sub-org"])

export const DoconchainCreditUsageQuerySchema = z.object({
	month: DoconchainCreditUsageMonthSchema.describe(
		'YYYY-MM calendar month, or "all" for full history (default: all)'
	),
})

export const DoconchainCreditUsageSummarySchema = z.object({
	projectCount: z.number().int().nonnegative(),
	credits: z.number().int().nonnegative(),
	parentCredits: z.number().int().nonnegative(),
	subOrgCredits: z.number().int().nonnegative(),
})

export const DoconchainCreditPoolRowSchema = z.object({
	key: z.string(),
	name: z.string(),
	kind: DoconchainCreditPoolKindSchema,
	projectCount: z.number().int().nonnegative(),
	credits: z.number().int().nonnegative(),
})

export const DoconchainCreditEnterpriseRowSchema = z.object({
	id: z.string().nullable(),
	name: z.string(),
	creditPool: DoconchainCreditPoolKindSchema,
	poolName: z.string(),
	projectCount: z.number().int().nonnegative(),
	credits: z.number().int().nonnegative(),
})

export const DoconchainCreditTransactionRowSchema = z.object({
	projectId: z.string(),
	title: z.string(),
	createdAt: z.string(),
	enpName: z.string(),
	enpEmail: z.string(),
	enterpriseName: z.string(),
	creditPool: DoconchainCreditPoolKindSchema,
	poolName: z.string(),
	credits: z.number().int().positive(),
})

export const DoconchainCreditUsageResultSchema = z.object({
	month: z.string(),
	creditsPerProject: z.literal(DOCONCHAIN_CREDITS_PER_PROJECT),
	months: z.array(z.string()),
	summary: DoconchainCreditUsageSummarySchema,
	pools: z.array(DoconchainCreditPoolRowSchema),
	enterprises: z.array(DoconchainCreditEnterpriseRowSchema),
	transactions: z.array(DoconchainCreditTransactionRowSchema),
})

export type DoconchainCreditUsageResult = z.infer<typeof DoconchainCreditUsageResultSchema>
export type DoconchainCreditPoolKind = z.infer<typeof DoconchainCreditPoolKindSchema>

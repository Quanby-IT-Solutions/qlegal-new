import { z } from "zod"

export const SUB_ORG_TOKEN_REQUEST_MIN = 1 as const
export const SUB_ORG_TOKEN_REQUEST_MAX = 100_000 as const

export const SubOrgTokenAllocationStatusEnum = z.enum([
	"pending",
	"quoted",
	"rejected",
	"cancelled",
	"paid",
	"approved",
])

export const EnpTokenGrantStatusEnum = z.enum(["pending", "approved", "rejected", "cancelled"])

export const SubOrgTokenLedgerEntryTypeEnum = z.enum([
	"allocation_purchase",
	"enp_grant",
	"enp_grant_reversal",
])

export const SubOrgTokenLedgerEntrySchema = z.object({
	id: z.string(),
	amountTokens: z.number().int(),
	balanceAfterTokens: z.number().int(),
	entryType: SubOrgTokenLedgerEntryTypeEnum,
	paymentIntentId: z.string().nullable(),
	allocationRequestId: z.string().nullable(),
	grantRequestId: z.string().nullable(),
	enpUserId: z.string().nullable(),
	createdAt: z.string(),
})

export const QuanbyTokenBankTransferInstructionsSchema = z.object({
	bankName: z.string().nullable(),
	accountName: z.string().nullable(),
	accountNumber: z.string().nullable(),
	notes: z.string().nullable(),
	/** Reference price used for offline restock (₱ per token). */
	phpPerToken: z.number().int().positive(),
})

export const SubOrgTokenPoolSchema = z.object({
	subOrgId: z.string(),
	subOrgName: z.string(),
	availableTokens: z.number().int().nonnegative(),
	/** @deprecated Firm admins no longer create allocation requests; always null for new clients. */
	openAllocation: z
		.object({
			id: z.string(),
			requestedTokens: z.number().int().positive(),
			quotedAmountPhp: z.number().int().positive().nullable(),
			status: SubOrgTokenAllocationStatusEnum,
			createdAt: z.string(),
		})
		.nullable(),
	bankTransfer: QuanbyTokenBankTransferInstructionsSchema,
	recentLedger: z.array(SubOrgTokenLedgerEntrySchema),
	updatedAt: z.string(),
})

export const CreditSubOrgTokensInputSchema = z.object({
	subOrgId: z.string().min(1),
	tokens: z.number().int().min(SUB_ORG_TOKEN_REQUEST_MIN).max(SUB_ORG_TOKEN_REQUEST_MAX),
})

export const CreditSubOrgTokensResultSchema = z.object({
	ok: z.literal(true),
	subOrgId: z.string(),
	subOrgName: z.string(),
	tokensCredited: z.number().int().positive(),
	availableTokens: z.number().int().nonnegative(),
	expectedAmountPhp: z.number().int().nonnegative(),
})

export const SubOrgTokenAllocationRequestSchema = z.object({
	id: z.string(),
	subOrgId: z.string(),
	subOrgName: z.string(),
	requestedByUserId: z.string(),
	requestedByName: z.string(),
	requestedByEmail: z.string().email(),
	requestedTokens: z.number().int().positive(),
	quotedAmountPhp: z.number().int().positive().nullable(),
	status: SubOrgTokenAllocationStatusEnum,
	createdAt: z.string(),
	quotedAt: z.string().nullable(),
	updatedAt: z.string(),
})

export const ListSubOrgTokenAllocationsInputSchema = z.object({
	status: SubOrgTokenAllocationStatusEnum.optional(),
	limit: z.coerce.number().int().min(1).max(200).optional().default(50),
	offset: z.coerce.number().int().min(0).optional().default(0),
})

export const ListSubOrgTokenAllocationsResultSchema = z.object({
	items: z.array(SubOrgTokenAllocationRequestSchema),
	total: z.number().int().nonnegative(),
})

export const CreateSubOrgTokenAllocationInputSchema = z.object({
	requestedTokens: z.number().int().min(SUB_ORG_TOKEN_REQUEST_MIN).max(SUB_ORG_TOKEN_REQUEST_MAX),
})

export const ApproveSubOrgTokenAllocationInputSchema = z.object({
	requestId: z.string().min(1),
})

export const RejectSubOrgTokenAllocationInputSchema = z.object({
	requestId: z.string().min(1),
	reason: z.string().trim().max(500).optional(),
})

export const EnpTokenGrantRequestSchema = z.object({
	id: z.string(),
	subOrgId: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	enpEmail: z.string().email(),
	requestedTokens: z.number().int().positive(),
	status: EnpTokenGrantStatusEnum,
	createdAt: z.string(),
	decidedAt: z.string().nullable(),
})

export const ListEnpTokenGrantRequestsResultSchema = z.object({
	items: z.array(EnpTokenGrantRequestSchema),
})

export const CreateEnpTokenGrantRequestInputSchema = z.object({
	requestedTokens: z.number().int().min(SUB_ORG_TOKEN_REQUEST_MIN).max(SUB_ORG_TOKEN_REQUEST_MAX),
})

export const DecideEnpTokenGrantInputSchema = z.object({
	requestId: z.string().min(1),
	reason: z.string().trim().max(500).optional(),
})

export const DirectEnpTokenGrantInputSchema = z.object({
	enpUserId: z.string().min(1),
	tokens: z.number().int().min(SUB_ORG_TOKEN_REQUEST_MIN).max(SUB_ORG_TOKEN_REQUEST_MAX),
})

export const SubOrgTokenGrantResultSchema = z.object({
	ok: z.literal(true),
	availableTokens: z.number().int().nonnegative(),
	enpAvailableTokens: z.number().int().nonnegative().optional(),
})

export const SubOrgTokenMemberSchema = z.object({
	userId: z.string(),
	name: z.string(),
	email: z.string().email(),
	availableTokens: z.number().int().nonnegative(),
})

export const ListSubOrgTokenMembersResultSchema = z.object({
	items: z.array(SubOrgTokenMemberSchema),
})

export type SubOrgTokenPool = z.infer<typeof SubOrgTokenPoolSchema>
export type QuanbyTokenBankTransferInstructions = z.infer<
	typeof QuanbyTokenBankTransferInstructionsSchema
>
export type SubOrgTokenAllocationRequest = z.infer<typeof SubOrgTokenAllocationRequestSchema>
export type ListSubOrgTokenAllocationsResult = z.infer<
	typeof ListSubOrgTokenAllocationsResultSchema
>
export type EnpTokenGrantRequest = z.infer<typeof EnpTokenGrantRequestSchema>
export type ListEnpTokenGrantRequestsResult = z.infer<typeof ListEnpTokenGrantRequestsResultSchema>
export type SubOrgTokenGrantResult = z.infer<typeof SubOrgTokenGrantResultSchema>
export type ListSubOrgTokenMembersResult = z.infer<typeof ListSubOrgTokenMembersResultSchema>
export type CreditSubOrgTokensResult = z.infer<typeof CreditSubOrgTokensResultSchema>

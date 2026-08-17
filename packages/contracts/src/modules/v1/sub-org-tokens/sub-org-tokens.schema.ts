import { z } from "zod"

import { MeetingPaymentBrandsSchema } from "../appointments/appointments.schema.js"
import { PaymentIntentStatusEnum } from "../shared/enums.js"

export const SUB_ORG_TOKEN_REQUEST_MIN = 1 as const
export const SUB_ORG_TOKEN_REQUEST_MAX = 100_000 as const
export const SUB_ORG_TOKEN_QUOTE_MAX_PHP = 10_000_000 as const

export const SubOrgTokenAllocationStatusEnum = z.enum([
	"pending",
	"quoted",
	"rejected",
	"cancelled",
	"paid",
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

export const SubOrgTokenPoolSchema = z.object({
	subOrgId: z.string(),
	subOrgName: z.string(),
	availableTokens: z.number().int().nonnegative(),
	openAllocation: z
		.object({
			id: z.string(),
			requestedTokens: z.number().int().positive(),
			quotedAmountPhp: z.number().int().positive().nullable(),
			status: SubOrgTokenAllocationStatusEnum,
			createdAt: z.string(),
		})
		.nullable(),
	recentLedger: z.array(SubOrgTokenLedgerEntrySchema),
	updatedAt: z.string(),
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

export const QuoteSubOrgTokenAllocationInputSchema = z.object({
	requestId: z.string().min(1),
	amountPhp: z.number().int().positive().max(SUB_ORG_TOKEN_QUOTE_MAX_PHP),
})

export const RejectSubOrgTokenAllocationInputSchema = z.object({
	requestId: z.string().min(1),
	reason: z.string().trim().max(500).optional(),
})

export const PaySubOrgTokenAllocationInputSchema = z.object({
	requestId: z.string().min(1),
	paymentOptionCode: z.string().min(1).optional(),
})

export const PaySubOrgTokenAllocationResultSchema = z.object({
	paymentIntentId: z.string(),
	checkoutUrl: z.string().nullable(),
	tokensToCredit: z.number().int().positive(),
	amountPhp: z.number().int().positive(),
	status: PaymentIntentStatusEnum,
	qrCode: z.string().nullable().optional(),
	selectedPaymentBrand: z.string().nullable().optional(),
	tlpeTestMode: z.boolean().optional(),
})

export const GetSubOrgTokenAllocationPayStatusInputSchema = z.object({
	paymentIntentId: z.string().min(1),
	syncFromRemote: z.coerce.boolean().optional(),
	tlpeTransactionId: z.string().min(1).optional(),
})

export const SubOrgTokenAllocationPayStatusSchema = z.object({
	paymentIntentId: z.string(),
	status: PaymentIntentStatusEnum,
	paid: z.boolean(),
	amountPhp: z.number().int().nonnegative(),
	tokensToCredit: z.number().int().nonnegative(),
	checkoutUrl: z.string().nullable().optional(),
	qrCode: z.string().nullable().optional(),
	selectedPaymentBrand: z.string().nullable().optional(),
	availableTokens: z.number().int().nonnegative().optional(),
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

export const SubOrgTokenPaymentBrandsSchema = MeetingPaymentBrandsSchema

export type SubOrgTokenPool = z.infer<typeof SubOrgTokenPoolSchema>
export type SubOrgTokenAllocationRequest = z.infer<typeof SubOrgTokenAllocationRequestSchema>
export type ListSubOrgTokenAllocationsResult = z.infer<
	typeof ListSubOrgTokenAllocationsResultSchema
>
export type PaySubOrgTokenAllocationResult = z.infer<typeof PaySubOrgTokenAllocationResultSchema>
export type SubOrgTokenAllocationPayStatus = z.infer<typeof SubOrgTokenAllocationPayStatusSchema>
export type EnpTokenGrantRequest = z.infer<typeof EnpTokenGrantRequestSchema>
export type ListEnpTokenGrantRequestsResult = z.infer<typeof ListEnpTokenGrantRequestsResultSchema>
export type SubOrgTokenGrantResult = z.infer<typeof SubOrgTokenGrantResultSchema>
export type ListSubOrgTokenMembersResult = z.infer<typeof ListSubOrgTokenMembersResultSchema>

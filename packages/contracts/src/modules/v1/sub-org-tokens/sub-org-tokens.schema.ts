import { z } from "zod"

import { MeetingPaymentBrandsSchema } from "../appointments/appointments.schema.js"
import { PaymentIntentStatusEnum } from "../shared/enums.js"
import {
	TOKEN_PHP_PER_TOKEN,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
} from "../tokens/tokens.schema.js"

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

/** Firm admin APN restock — same PHP bounds as personal Qredit purchase. */
export const CreateSubOrgRestockPurchaseInputSchema = z.object({
	amountPhp: z
		.number()
		.int()
		.min(TOKEN_PURCHASE_MIN_PHP)
		.max(TOKEN_PURCHASE_MAX_PHP)
		.refine(n => n % TOKEN_PHP_PER_TOKEN === 0, {
			message: `Amount must be a multiple of ₱${TOKEN_PHP_PER_TOKEN}`,
		}),
	paymentOptionCode: z.string().min(1).optional(),
})

export const CreateSubOrgRestockPurchaseResultSchema = z.object({
	paymentIntentId: z.string(),
	checkoutUrl: z.string().nullable(),
	tokensToCredit: z.number().int().positive(),
	amountPhp: z.number().int().positive(),
	status: PaymentIntentStatusEnum,
	qrCode: z.string().nullable().optional(),
	selectedPaymentBrand: z.string().nullable().optional(),
	tlpeTestMode: z.boolean().optional(),
	/** Billeroo invoice reference when restock uses email purchase-request. */
	billerooInvoiceReference: z.string().nullable().optional(),
	/** Email Billeroo sends the restock invoice to. */
	billerooPaymentEmail: z.string().nullable().optional(),
})

export const GetSubOrgRestockPurchaseStatusInputSchema = z.object({
	paymentIntentId: z.string().min(1),
	syncFromRemote: z.coerce.boolean().optional(),
	tlpeTransactionId: z.string().min(1).optional(),
})

export const SubOrgRestockPurchaseStatusSchema = z.object({
	paymentIntentId: z.string(),
	status: PaymentIntentStatusEnum,
	paid: z.boolean(),
	amountPhp: z.number().int().nonnegative(),
	tokensToCredit: z.number().int().nonnegative(),
	checkoutUrl: z.string().nullable().optional(),
	qrCode: z.string().nullable().optional(),
	selectedPaymentBrand: z.string().nullable().optional(),
	availableTokens: z.number().int().nonnegative().optional(),
	billerooInvoiceReference: z.string().nullable().optional(),
	billerooPaymentEmail: z.string().nullable().optional(),
})

export const SubOrgRestockPaymentBrandsSchema = MeetingPaymentBrandsSchema.extend({
	/** When `billeroo`, UI uses Confirm → email invoice (no TLPE brand picker). */
	checkoutMode: z.enum(["billeroo", "tlpe"]).optional(),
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
export type CreateSubOrgRestockPurchaseInput = z.infer<
	typeof CreateSubOrgRestockPurchaseInputSchema
>
export type CreateSubOrgRestockPurchaseResult = z.infer<
	typeof CreateSubOrgRestockPurchaseResultSchema
>
export type SubOrgRestockPurchaseStatus = z.infer<typeof SubOrgRestockPurchaseStatusSchema>
export type SubOrgRestockPaymentBrands = z.infer<typeof SubOrgRestockPaymentBrandsSchema>

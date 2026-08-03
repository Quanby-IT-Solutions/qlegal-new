import { z } from "zod"

import { MeetingPaymentBrandsSchema } from "../appointments/appointments.schema.js"
import { PaymentIntentStatusEnum } from "../shared/enums.js"

/** ₱1 = 1 token. Client chooses a custom purchase amount within these bounds. */
export const TOKEN_PURCHASE_MIN_PHP = 10 as const
export const TOKEN_PURCHASE_MAX_PHP = 50_000 as const

export const TokenLedgerEntryTypeEnum = z.enum(["purchase"])

export const TokenLedgerEntrySchema = z.object({
	id: z.string(),
	amountTokens: z.number().int(),
	balanceAfterTokens: z.number().int(),
	entryType: TokenLedgerEntryTypeEnum,
	paymentIntentId: z.string().nullable(),
	createdAt: z.string(),
})

export const TokenBalanceSchema = z.object({
	availableTokens: z.number().int().nonnegative(),
	recentLedger: z.array(TokenLedgerEntrySchema),
	updatedAt: z.string().optional(),
})

export const TokenListLedgerInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(50),
})

export const TokenListLedgerResultSchema = z.object({
	items: z.array(TokenLedgerEntrySchema),
})

export const CreateTokenPurchaseInputSchema = z.object({
	amountPhp: z
		.number()
		.int()
		.min(TOKEN_PURCHASE_MIN_PHP)
		.max(TOKEN_PURCHASE_MAX_PHP),
	paymentOptionCode: z.string().min(1).optional(),
})

export const CreateTokenPurchaseResultSchema = z.object({
	paymentIntentId: z.string(),
	checkoutUrl: z.string().nullable(),
	tokensToCredit: z.number().int().positive(),
	amountPhp: z.number().int().positive(),
	status: PaymentIntentStatusEnum,
	qrCode: z.string().nullable().optional(),
	selectedPaymentBrand: z.string().nullable().optional(),
	tlpeTestMode: z.boolean().optional(),
})

export const GetTokenPurchaseStatusInputSchema = z.object({
	paymentIntentId: z.string().min(1),
	syncFromRemote: z.coerce.boolean().optional(),
})

export const TokenPurchaseStatusSchema = z.object({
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

export const TokenPaymentBrandsSchema = MeetingPaymentBrandsSchema

export type TokenBalance = z.infer<typeof TokenBalanceSchema>
export type TokenLedgerEntry = z.infer<typeof TokenLedgerEntrySchema>
export type TokenListLedgerResult = z.infer<typeof TokenListLedgerResultSchema>
export type CreateTokenPurchaseInput = z.infer<typeof CreateTokenPurchaseInputSchema>
export type CreateTokenPurchaseResult = z.infer<typeof CreateTokenPurchaseResultSchema>
export type TokenPurchaseStatus = z.infer<typeof TokenPurchaseStatusSchema>

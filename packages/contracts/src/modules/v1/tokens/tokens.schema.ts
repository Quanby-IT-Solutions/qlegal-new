import { z } from "zod"

import { MeetingPaymentBrandsSchema } from "../appointments/appointments.schema.js"
import { PaymentIntentStatusEnum } from "../shared/enums.js"

/** ₱30 = 1 token. Purchase amount must be a multiple of this value. */
export const TOKEN_PHP_PER_TOKEN = 30 as const
export const TOKEN_PURCHASE_MIN_PHP = TOKEN_PHP_PER_TOKEN
/** Floor to a multiple of TOKEN_PHP_PER_TOKEN so max is always a valid purchase amount. */
export const TOKEN_PURCHASE_MAX_PHP = 49_980 as const

export const TokenLedgerEntryTypeEnum = z.enum([
	"purchase",
	"kyc",
	"session_fee",
	"debt_repay",
])

export const TokenLedgerEntrySchema = z.object({
	id: z.string(),
	amountTokens: z.number().int(),
	balanceAfterTokens: z.number().int(),
	entryType: TokenLedgerEntryTypeEnum,
	paymentIntentId: z.string().nullable(),
	appointmentId: z.string().nullable().optional(),
	hypervergeTransactionId: z.string().nullable().optional(),
	metadata: z.record(z.string(), z.unknown()).nullable().optional(),
	createdAt: z.string(),
})

export const TokenBalanceSchema = z.object({
	availableTokens: z.number().int().nonnegative(),
	tokenDebt: z.number().int().nonnegative().default(0),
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
		.max(TOKEN_PURCHASE_MAX_PHP)
		.refine(n => n % TOKEN_PHP_PER_TOKEN === 0, {
			message: `Amount must be a multiple of ₱${TOKEN_PHP_PER_TOKEN}`,
		}),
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
	/** AltPayNet gateway id from redirect (?transaction_id=) — required for reliable /sync. */
	tlpeTransactionId: z.string().min(1).optional(),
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
	tokenDebt: z.number().int().nonnegative().optional(),
})

export const TokenPaymentBrandsSchema = MeetingPaymentBrandsSchema

export const GetSessionTokenChargePreviewInputSchema = z.object({
	appointmentId: z.string().min(1),
})

/** Live estimate of ENP session token debit (liveness + documents). */
export const SessionTokenChargePreviewSchema = z.object({
	appointmentId: z.string(),
	livenessTokens: z.number().int().nonnegative(),
	documentTokens: z.number().int().nonnegative(),
	totalTokens: z.number().int().nonnegative(),
	participantCount: z.number().int().nonnegative(),
	documentCount: z.number().int().nonnegative(),
	alreadyCharged: z.boolean(),
	availableTokens: z.number().int().nonnegative(),
	tokenDebt: z.number().int().nonnegative(),
})

export type TokenBalance = z.infer<typeof TokenBalanceSchema>
export type TokenLedgerEntry = z.infer<typeof TokenLedgerEntrySchema>
export type TokenListLedgerResult = z.infer<typeof TokenListLedgerResultSchema>
export type CreateTokenPurchaseInput = z.infer<typeof CreateTokenPurchaseInputSchema>
export type CreateTokenPurchaseResult = z.infer<typeof CreateTokenPurchaseResultSchema>
export type TokenPurchaseStatus = z.infer<typeof TokenPurchaseStatusSchema>
export type SessionTokenChargePreview = z.infer<typeof SessionTokenChargePreviewSchema>

import { z } from "zod"

import { MeetingPaymentBrandsSchema } from "../appointments/appointments.schema.js"
import { PaymentIntentStatusEnum } from "../shared/enums.js"

/** Client rate: ₱50 = 1 token. */
export const CLIENT_TOKEN_PHP_PER_TOKEN = 50 as const
/** ENP rate: ₱30 = 1 token. */
export const ENP_TOKEN_PHP_PER_TOKEN = 30 as const
/**
 * @deprecated Prefer CLIENT_TOKEN_PHP_PER_TOKEN / ENP_TOKEN_PHP_PER_TOKEN.
 * Kept as the ENP rate for backward-compatible imports.
 */
export const TOKEN_PHP_PER_TOKEN = ENP_TOKEN_PHP_PER_TOKEN
/** Lowest valid purchase step (ENP rate). Role-specific multiples are enforced in the service. */
export const TOKEN_PURCHASE_MIN_PHP = ENP_TOKEN_PHP_PER_TOKEN
/** Floor to a multiple of the smaller rate so max is always a valid purchase amount. */
export const TOKEN_PURCHASE_MAX_PHP = 49_980 as const
/** Free tokens credited once when a new user's wallet is created. */
export const TOKEN_SIGNUP_BONUS = 3 as const

export const TokenPayerRoleEnum = z.enum(["client", "enp"])
export type TokenPayerRole = z.infer<typeof TokenPayerRoleEnum>

export function phpPerTokenForRole(role: TokenPayerRole): number {
	return role === "enp" ? ENP_TOKEN_PHP_PER_TOKEN : CLIENT_TOKEN_PHP_PER_TOKEN
}

/** Whole tokens from PHP at the given rate (floor). */
export function tokensFromPhp(php: number, rate: number): number {
	const n = Math.max(0, Math.floor(Number(php) || 0))
	const r = Math.max(1, Math.floor(Number(rate) || 0))
	return Math.floor(n / r)
}

export function phpFromTokens(tokens: number, rate: number): number {
	const t = Math.max(0, Math.floor(Number(tokens) || 0))
	const r = Math.max(1, Math.floor(Number(rate) || 0))
	return t * r
}

/** Client cancel/no-show fee in tokens (₱75 / ₱50 = 1.5). */
export function cancellationFeeTokensForClient(feePhp = 75): number {
	return Math.max(0, Number(feePhp) || 0) / CLIENT_TOKEN_PHP_PER_TOKEN
}

export const TokenLedgerEntryTypeEnum = z.enum([
	"purchase",
	"signup_bonus",
	"kyc",
	"session_fee",
	"session_liveness",
	"session_documents",
	"session_livekit",
	"debt_repay",
	"cancel_credit",
	"quote_apply",
	"quote_apply_reversal",
	"wallet_migration",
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

/** Still-open debt line from a session (or other) charge that exceeded available tokens. */
export const TokenOutstandingDebtSchema = z.object({
	ledgerId: z.string(),
	entryType: z.union([TokenLedgerEntryTypeEnum, z.literal("unspecified")]),
	amountTokens: z.number().int().positive(),
	originalAmountTokens: z.number().int().positive(),
	appointmentId: z.string().nullable().optional(),
	appointmentTitle: z.string().nullable().optional(),
	createdAt: z.string(),
	label: z.string(),
})

export const TokenBalanceSchema = z.object({
	availableTokens: z.number().int().nonnegative(),
	tokenDebt: z.number().int().nonnegative().default(0),
	/** Sub-token peso leftovers from cancel credits (client rate). */
	residualPhp: z.number().int().nonnegative().default(0),
	/** PHP-per-token for this user (50 client / 30 ENP). */
	phpPerToken: z.number().int().positive(),
	payerRole: TokenPayerRoleEnum,
	/** Spendable cancel/purchase credit as PHP (tokens * rate + residual). */
	availableCreditPhp: z.number().int().nonnegative().default(0),
	/** Line items that make up `tokenDebt` (FIFO after purchases / debt_repay). */
	outstandingDebts: z.array(TokenOutstandingDebtSchema).default([]),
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
	amountPhp: z.number().int().min(TOKEN_PURCHASE_MIN_PHP).max(TOKEN_PURCHASE_MAX_PHP),
	paymentOptionCode: z.string().min(1).optional(),
})

export const CreateTokenPurchaseResultSchema = z.object({
	paymentIntentId: z.string(),
	checkoutUrl: z.string().nullable(),
	tokensToCredit: z.number().int().positive(),
	amountPhp: z.number().int().positive(),
	phpPerToken: z.number().int().positive(),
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
	phpPerToken: z.number().int().positive().optional(),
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

/** Live estimate of multi-payer session token charges. */
export const SessionTokenChargePreviewSchema = z.object({
	appointmentId: z.string(),
	livenessTokens: z.number().int().nonnegative(),
	documentTokens: z.number().int().nonnegative(),
	livekitTokens: z.number().int().nonnegative().default(0),
	totalTokens: z.number().int().nonnegative(),
	participantCount: z.number().int().nonnegative(),
	documentCount: z.number().int().nonnegative(),
	alreadyCharged: z.boolean(),
	availableTokens: z.number().int().nonnegative(),
	tokenDebt: z.number().int().nonnegative(),
})

export const TokenApplyToQuoteInputSchema = z.object({
	appointmentId: z.string().min(1),
})

export const TokenApplyToQuoteResultSchema = z.object({
	appliedPhp: z.number().int().nonnegative(),
	appliedTokens: z.number().int().nonnegative(),
	remainingDuePhp: z.number().int().nonnegative(),
	availableTokens: z.number().int().nonnegative(),
	availableCreditPhp: z.number().int().nonnegative(),
	fullyCovered: z.boolean(),
	appointmentId: z.string(),
	appointmentStatus: z.string().optional(),
})

export const TokenRemoveFromQuoteInputSchema = z.object({
	appointmentId: z.string().min(1),
})

export const TokenRemoveFromQuoteResultSchema = z.object({
	restoredPhp: z.number().int().nonnegative(),
	availableTokens: z.number().int().nonnegative(),
	availableCreditPhp: z.number().int().nonnegative(),
	amountDuePhp: z.number().int().nonnegative(),
	appointmentId: z.string(),
})

export type TokenBalance = z.infer<typeof TokenBalanceSchema>
export type TokenLedgerEntry = z.infer<typeof TokenLedgerEntrySchema>
export type TokenOutstandingDebt = z.infer<typeof TokenOutstandingDebtSchema>
export type TokenListLedgerResult = z.infer<typeof TokenListLedgerResultSchema>
export type CreateTokenPurchaseInput = z.infer<typeof CreateTokenPurchaseInputSchema>
export type CreateTokenPurchaseResult = z.infer<typeof CreateTokenPurchaseResultSchema>
export type TokenPurchaseStatus = z.infer<typeof TokenPurchaseStatusSchema>
export type SessionTokenChargePreview = z.infer<typeof SessionTokenChargePreviewSchema>
export type TokenApplyToQuoteResult = z.infer<typeof TokenApplyToQuoteResultSchema>
export type TokenRemoveFromQuoteResult = z.infer<typeof TokenRemoveFromQuoteResultSchema>

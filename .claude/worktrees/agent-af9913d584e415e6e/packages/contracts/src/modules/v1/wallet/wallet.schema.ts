import { z } from "zod"

/** Fixed PHP fee for 2nd+ client cancels and for client no-show after ENP starts a meeting. */
export const CLIENT_CANCELLATION_FEE_PHP = 75 as const

export const WalletLedgerEntryTypeEnum = z.enum([
	"cancel_credit",
	"cancellation_fee",
	"quote_apply",
	"quote_apply_reversal",
	"refund_pending",
	"refund_completed",
	"refund_rejected",
	"migration",
])

export const WalletLedgerEntrySchema = z.object({
	id: z.string(),
	amountPhp: z.number().int(),
	balanceAfterPhp: z.number().int(),
	remainingPhp: z.number().int().nullable(),
	entryType: WalletLedgerEntryTypeEnum,
	appointmentId: z.string().nullable(),
	/** Booking title when the entry is tied to an appointment (cancel credit, quote apply, etc.). */
	appointmentTitle: z.string().nullable().optional(),
	paymentIntentId: z.string().nullable(),
	refundRequestId: z.string().nullable(),
	createdAt: z.string(),
})

export const WalletSchema = z.object({
	availableBalancePhp: z.number().int().nonnegative(),
	recentLedger: z.array(WalletLedgerEntrySchema),
	pendingRefundPhp: z.number().int().nonnegative().optional(),
	updatedAt: z.string().optional(),
})

export const WalletListLedgerInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(50),
})

export const WalletListLedgerResultSchema = z.object({
	items: z.array(WalletLedgerEntrySchema),
})

export const EnpWalletLedgerEntryTypeEnum = z.enum(["no_show_fee", "cancellation_fee", "payout"])

export const EnpWalletLedgerEntrySchema = z.object({
	id: z.string(),
	amountPhp: z.number().int(),
	balanceAfterPhp: z.number().int(),
	entryType: EnpWalletLedgerEntryTypeEnum,
	appointmentId: z.string().nullable(),
	paymentIntentId: z.string().nullable(),
	createdAt: z.string(),
})

export const EnpWalletSchema = z.object({
	availableBalancePhp: z.number().int().nonnegative(),
	recentLedger: z.array(EnpWalletLedgerEntrySchema),
	updatedAt: z.string().optional(),
})

export const EnpWalletListLedgerInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(50),
})

export const EnpWalletListLedgerResultSchema = z.object({
	items: z.array(EnpWalletLedgerEntrySchema),
})

export const WalletApplyToQuoteInputSchema = z.object({
	appointmentId: z.string().min(1),
})

export const WalletApplyToQuoteResultSchema = z.object({
	appliedPhp: z.number().int().nonnegative(),
	remainingDuePhp: z.number().int().nonnegative(),
	availableBalancePhp: z.number().int().nonnegative(),
	/** True when wallet covered the full quote and the appointment was confirmed. */
	fullyCovered: z.boolean(),
	appointmentId: z.string(),
	appointmentStatus: z.string().optional(),
})

export const WalletRemoveFromQuoteInputSchema = z.object({
	appointmentId: z.string().min(1),
})

export const WalletRemoveFromQuoteResultSchema = z.object({
	restoredPhp: z.number().int().nonnegative(),
	availableBalancePhp: z.number().int().nonnegative(),
	amountDuePhp: z.number().int().nonnegative(),
	appointmentId: z.string(),
})

/** Minimum wallet refund amount in PHP. */
export const WALLET_REFUND_MIN_PHP = 10

export const WalletRequestRefundInputSchema = z.object({
	/** Defaults to full available balance. */
	amountPhp: z.number().int().min(WALLET_REFUND_MIN_PHP).optional(),
})

export const WalletRequestRefundResultSchema = z.object({
	requestedPhp: z.number().int().min(WALLET_REFUND_MIN_PHP),
	availableBalancePhp: z.number().int().nonnegative(),
	refundRequestIds: z.array(z.string()),
})

export const CreateCancellationFeePaymentInputSchema = z.object({
	appointmentId: z.string().min(1),
})

export const CreateCancellationFeePaymentResultSchema = z.object({
	paymentIntentId: z.string(),
	amountPhp: z.number().int().positive(),
	status: z.string(),
	checkoutUrl: z.string().nullable().optional(),
})

export const ClientCancelPreviewSchema = z.object({
	appointmentId: z.string(),
	isFirstFreeCancellation: z.boolean(),
	cancellationFeePhp: z.number().int().nonnegative(),
	/** Cancel-origin tokens still in the unified wallet. */
	reusableTokenCreditTokens: z.number().int().nonnegative(),
	reusableTokenCreditPhp: z.number().int().nonnegative(),
	/** Meeting payment that would be converted into tokens at ₱50/token (0 if unpaid/cash). */
	creditToTokenPhp: z.number().int().nonnegative(),
	creditToTokenTokens: z.number().int().nonnegative(),
	/**
	 * Legacy: was true when 2nd+ cancel needed wallet balance / checkout.
	 * Always false now — fee is deferred to the next quote.
	 */
	requiresCancellationFeePayment: z.boolean(),
	/** ₱75 (or 0) that will be added to the client's next paid booking quote. */
	deferFeeToNextQuotePhp: z.number().int().nonnegative(),
	netTokenCreditAfterCancelPhp: z.number().int(),
	netTokenCreditAfterCancelTokens: z.number().int().nonnegative(),
})

export type Wallet = z.infer<typeof WalletSchema>
export type WalletLedgerEntry = z.infer<typeof WalletLedgerEntrySchema>
export type WalletListLedgerResult = z.infer<typeof WalletListLedgerResultSchema>
export type WalletApplyToQuoteInput = z.infer<typeof WalletApplyToQuoteInputSchema>
export type WalletApplyToQuoteResult = z.infer<typeof WalletApplyToQuoteResultSchema>
export type WalletRemoveFromQuoteInput = z.infer<typeof WalletRemoveFromQuoteInputSchema>
export type WalletRemoveFromQuoteResult = z.infer<typeof WalletRemoveFromQuoteResultSchema>
export type WalletRequestRefundInput = z.infer<typeof WalletRequestRefundInputSchema>
export type WalletRequestRefundResult = z.infer<typeof WalletRequestRefundResultSchema>
export type ClientCancelPreview = z.infer<typeof ClientCancelPreviewSchema>
export type CreateCancellationFeePaymentInput = z.infer<
	typeof CreateCancellationFeePaymentInputSchema
>
export type CreateCancellationFeePaymentResult = z.infer<
	typeof CreateCancellationFeePaymentResultSchema
>
export type EnpWallet = z.infer<typeof EnpWalletSchema>
export type EnpWalletLedgerEntry = z.infer<typeof EnpWalletLedgerEntrySchema>

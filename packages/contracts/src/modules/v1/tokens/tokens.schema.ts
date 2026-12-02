import { z } from "zod"

import { MeetingPaymentBrandsSchema } from "../appointments/appointments.schema.js"
import { PaymentIntentStatusEnum } from "../shared/enums.js"
import { BoundedJsonRecordSchema } from "../shared/schemas.js"

/** ₱50 = 1 token. Purchase amount must be a multiple of this value. */
export const TOKEN_PHP_PER_TOKEN = 50 as const
export const TOKEN_PURCHASE_MIN_PHP = TOKEN_PHP_PER_TOKEN
/** Floor to a multiple of TOKEN_PHP_PER_TOKEN so max is always a valid purchase amount. */
export const TOKEN_PURCHASE_MAX_PHP = 50_000 as const
/** Free tokens credited once when a new user's wallet is created. */
export const TOKEN_SIGNUP_BONUS = 3 as const

/**
 * The packs offered on every Increase Qredits surface, in pesos.
 *
 * Read as Qredits: 20 · 50 · 100 · 150 · 200 · 500 · 750 · 1,000. Pesos is what the API
 * charges in, so that is what this holds and what the tile divides.
 *
 * **One ladder, not one per screen.** The personal dialog and the firm-admin APN restock
 * card each kept their own copy of this array, which is how they came to disagree the
 * moment one of them moved. They share purchase bounds — see
 * `CreateSubOrgRestockPurchaseInputSchema` — so they share the ladder too.
 *
 * Every value must satisfy `TOKEN_PURCHASE_MIN_PHP`, `TOKEN_PURCHASE_MAX_PHP` and the
 * multiple-of-50 rule, or the tile passes the UI and fails validation on submit; the top
 * pack sits exactly on the maximum. `tokens.schema.test.ts` holds that line.
 */
export const TOKEN_PURCHASE_PRESETS_PHP: readonly number[] = [
	1_000, 2_500, 5_000, 7_500, 10_000, 25_000, 37_500, 50_000,
]

/** The pack a purchase surface opens on: 20 Qredits, the entry tier. */
export const TOKEN_PURCHASE_DEFAULT_PHP = 1_000 as const

export const TokenLedgerEntryTypeEnum = z.enum([
	"purchase",
	"signup_bonus",
	"kyc",
	"session_fee",
	"session_liveness",
	"session_documents",
	"session_livekit",
	"session_kyc",
	"session_time",
	"debt_repay",
	"wallet_migration",
	"cancel_credit",
	"cancel_credit_migration",
	"quote_apply",
	"quote_apply_reversal",
	"hearing_apply",
	"sub_org_grant",
	"storage_upgrade",
	"ren_reschedule",
	"enp_full_cancellation",
	"enp_reschedule",
	"notarial_request_processing",
	"voucher_redeem",
	"billeroo_sync",
	"postpaid_settlement",
	"signup_bonus_forfeit",
	"admin_grant",
])

/**
 * Wallet / ledger Qredit amounts. Not `.int()` — DB + OFW promo use 1-decimal values (e.g. 2.5).
 * Strict int encode on getBalance surfaces as "Output validation failed".
 */
export const TokenLedgerEntrySchema = z.object({
	id: z.string(),
	/** Signed: positive credit, negative debit. Allows 1-decimal OFW promo amounts. */
	amountTokens: z.number(),
	balanceAfterTokens: z.number(),
	entryType: TokenLedgerEntryTypeEnum,
	paymentIntentId: z.string().nullable(),
	appointmentId: z.string().nullable().optional(),
	hypervergeTransactionId: z.string().nullable().optional(),
	metadata: BoundedJsonRecordSchema.nullable().optional(),
	createdAt: z.string(),
})

/** Still-open debt line from a session (or other) charge that exceeded available tokens. */
export const TokenOutstandingDebtSchema = z.object({
	ledgerId: z.string(),
	entryType: z.union([TokenLedgerEntryTypeEnum, z.literal("unspecified")]),
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	amountTokens: z.number().positive(),
	originalAmountTokens: z.number().positive(),
	appointmentId: z.string().nullable().optional(),
	appointmentTitle: z.string().nullable().optional(),
	createdAt: z.string(),
	label: z.string(),
})

/** Postpaid billing state for an ENP wallet. */
export const TokenPostpaidStateSchema = z.object({
	/** Spends past the balance are allowed and billed monthly. */
	active: z.boolean(),
	/** Postpaid applies to this wallet (module on and the user is an ENP), suspended or not. */
	enabled: z.boolean(),
	/** An overdue statement suspended postpaid; prepaid rules apply until it's paid. */
	suspended: z.boolean(),
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	unbilledTokens: z.number().nonnegative(),
	unbilledPhp: z.number().int().nonnegative(),
	/** Most postpaid Qredits the wallet may owe (unbilled plus unpaid statements). */
	creditLimitTokens: z.number().nonnegative().optional(),
	/** Postpaid Qredits still available before new spends are blocked. */
	remainingTokens: z.number().nonnegative().optional(),
	/** Owed Qredits are at least 80% of the limit. */
	nearLimit: z.boolean().optional(),
})

export const TokenBalanceSchema = z.object({
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	availableTokens: z.number().nonnegative(),
	tokenDebt: z.number().nonnegative().default(0),
	/**
	 * Portion of `availableTokens` that still originates from cancelled-booking credits.
	 * Capped by current available balance (session spend can reduce this implicitly).
	 */
	fromCancellationTokens: z.number().nonnegative().default(0),
	/** Portion of `availableTokens` from signup bonus / admin codes (local only, spent first). */
	bonusTokens: z.number().nonnegative().default(0),
	/** Billeroo-paid Qredits still waiting for AltPayNet approval; not spendable yet. */
	pendingApprovalTokens: z.number().nonnegative().default(0),
	/** Approved vouchers on the ENP's Billeroo company. Null when Billeroo is off or unreachable. */
	billerooAvailableVouchers: z.number().int().nonnegative().nullable().optional(),
	/** Line items that make up `tokenDebt` (FIFO after purchases / debt_repay). */
	outstandingDebts: z.array(TokenOutstandingDebtSchema).default([]),
	recentLedger: z.array(TokenLedgerEntrySchema),
	updatedAt: z.string().optional(),
	postpaid: TokenPostpaidStateSchema.optional(),
})

export const TokenListLedgerInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(50),
})

export const TokenListLedgerResultSchema = z.object({
	items: z.array(TokenLedgerEntrySchema),
})

export const TokenApplyToQuoteInputSchema = z.object({
	appointmentId: z.string().min(1),
})

export const TokenApplyToQuoteResultSchema = z.object({
	appliedTokens: z.number().nonnegative(),
	appliedPhp: z.number().int().nonnegative(),
	remainingDuePhp: z.number().int().nonnegative(),
	availableTokens: z.number().nonnegative(),
	fromCancellationTokens: z.number().nonnegative(),
	fullyCovered: z.boolean(),
	appointmentId: z.string(),
	appointmentStatus: z.string().optional(),
})

export const TokenRemoveFromQuoteInputSchema = z.object({
	appointmentId: z.string().min(1),
})

export const TokenRemoveFromQuoteResultSchema = z.object({
	restoredTokens: z.number().nonnegative(),
	restoredPhp: z.number().int().nonnegative(),
	availableTokens: z.number().nonnegative(),
	fromCancellationTokens: z.number().nonnegative(),
	amountDuePhp: z.number().int().nonnegative(),
	appointmentId: z.string(),
})

export const TokenPurchaseChannelEnum = z.enum(["altpaynet", "external"])

export const ExternalTokenPurchaseProofStatusEnum = z.enum([
	"awaiting_proof",
	"submitted",
	"rejected",
	"confirmed",
])

/** ENP-facing state of a Qredit purchase paid by bank transfer to Quanby. */
export const ExternalTokenPurchaseSummarySchema = z.object({
	proofStatus: ExternalTokenPurchaseProofStatusEnum,
	referenceNo: z.string().nullable(),
	proofSubmittedAt: z.string().nullable(),
	rejectionReason: z.string().nullable(),
	hasProof: z.boolean(),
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
	/** Required on an ENP's first Qredit purchase — confirms they read the QLegal Supplement PDF. */
	acknowledgedSupplement: z.literal(true).optional(),
	/** AltPayNet (Billeroo email invoice) or a bank transfer to Quanby confirmed by a super admin. */
	channel: TokenPurchaseChannelEnum.default("altpaynet"),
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
	/** Set when checkout is Billeroo invoice → pay via email; no AltPayNet link. */
	billerooInvoiceReference: z.string().nullable().optional(),
	/** ENP email Billeroo will use for the payment/invoice notice. */
	billerooPaymentEmail: z.string().nullable().optional(),
	externalPayment: ExternalTokenPurchaseSummarySchema.nullable().optional(),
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
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	availableTokens: z.number().nonnegative().optional(),
	tokenDebt: z.number().nonnegative().optional(),
	billerooInvoiceReference: z.string().nullable().optional(),
	billerooPaymentEmail: z.string().nullable().optional(),
	externalPayment: ExternalTokenPurchaseSummarySchema.nullable().optional(),
})

export const OpenExternalTokenPurchaseSchema = z.object({
	purchase: TokenPurchaseStatusSchema.nullable(),
})

export const TokenPurchaseIntentIdSchema = z.object({
	paymentIntentId: z.string().min(1),
})

export const SubmitExternalTokenPurchaseProofInputSchema = TokenPurchaseIntentIdSchema.extend({
	proofFileObjectId: z.string().min(1),
	referenceNo: z.string().trim().min(1).max(100),
})

export const RejectExternalTokenPurchaseInputSchema = TokenPurchaseIntentIdSchema.extend({
	reason: z.string().trim().min(1).max(500),
})

/** Superadmin confirm; `amountReceivedPhp` required for postpaid statement transfers. */
export const ConfirmExternalTokenPurchaseInputSchema = TokenPurchaseIntentIdSchema.extend({
	amountReceivedPhp: z.number().int().positive().optional(),
})

export const ExternalTokenPurchaseProofUrlSchema = z.object({
	url: z.string(),
	mimeType: z.string().nullable(),
})

export const AdminExternalTokenPurchaseFilterEnum = z.enum([
	"submitted",
	"awaiting_proof",
	"rejected",
	"confirmed",
	"all",
])

export const AdminListExternalTokenPurchasesInputSchema = z.object({
	status: AdminExternalTokenPurchaseFilterEnum.optional().default("submitted"),
	page: z.coerce.number().int().min(1).optional().default(1),
	pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
})

export const AdminExternalTokenPurchaseSchema = z.object({
	paymentIntentId: z.string(),
	/** Qredit pack purchase, or payment of a monthly postpaid statement. */
	kind: z.enum(["qredit_purchase", "postpaid_statement"]).optional(),
	enpUserId: z.string(),
	enpName: z.string().nullable(),
	enpEmail: z.string().nullable(),
	/** Amount on this payment intent (remaining due for a statement transfer). */
	amountPhp: z.number().int().nonnegative(),
	/** Full statement total when kind is postpaid_statement. */
	statementAmountPhp: z.number().int().nonnegative().optional(),
	/** Already confirmed toward the statement before this transfer. */
	amountPaidPhp: z.number().int().nonnegative().optional(),
	tokensToCredit: z.number().int().nonnegative(),
	status: PaymentIntentStatusEnum,
	proofStatus: ExternalTokenPurchaseProofStatusEnum,
	referenceNo: z.string().nullable(),
	proofSubmittedAt: z.string().nullable(),
	rejectionReason: z.string().nullable(),
	hasProof: z.boolean(),
	createdAt: z.string(),
	confirmedAt: z.string().nullable(),
})

export const AdminListExternalTokenPurchasesResultSchema = z.object({
	items: z.array(AdminExternalTokenPurchaseSchema),
	total: z.number().int().nonnegative(),
	page: z.number().int().min(1),
	pageSize: z.number().int().min(1),
})

export const TokenPaymentBrandsSchema = MeetingPaymentBrandsSchema

export const GetSessionTokenChargePreviewInputSchema = z.object({
	appointmentId: z.string().min(1),
})

export const GetDocumentReviewTokenEstimateInputSchema = z.object({
	reviewRequestId: z.string().min(1),
})

export const SessionTokenChargeBreakdownLineSchema = z.object({
	label: z.string(),
	tokens: z.number().nonnegative(),
})

/** Live estimate of multi-payer session token charges. */
export const SessionQreditChargedLineSchema = z.object({
	entryType: z.string(),
	label: z.string(),
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	tokens: z.number().nonnegative(),
})

export const SessionQreditChargedSchema = z.object({
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	totalTokens: z.number().nonnegative(),
	coveredByBalanceTokens: z.number().nonnegative(),
	postpaidTokens: z.number().nonnegative(),
	chargedAt: z.string().nullable(),
	lines: z.array(SessionQreditChargedLineSchema),
})

export const SessionTokenChargePreviewSchema = z.object({
	appointmentId: z.string().optional(),
	reviewRequestId: z.string().optional(),
	expectedSessionSignerCount: z.number().int().nonnegative().default(2),
	livenessTokens: z.number().nonnegative(),
	documentTokens: z.number().nonnegative(),
	livekitTokens: z.number().nonnegative().default(0),
	kycTokens: z.number().nonnegative().default(0),
	totalTokens: z.number().nonnegative(),
	participantCount: z.number().int().nonnegative(),
	documentCount: z.number().int().nonnegative(),
	alreadyCharged: z.boolean().default(false),
	isEstimate: z.boolean().default(true),
	breakdown: z.array(SessionTokenChargeBreakdownLineSchema).default([]),
	meetingTimeNote: z.string().nullable().optional(),
	/**
	 * Consultation location used for the estimate (`false` = overseas rate).
	 * Null/omitted for notarization or when unknown.
	 */
	isInPhilippines: z.boolean().nullable().optional(),
	/** Consultation time Qredit multiplier (e.g. 0.5 for staff OFW promo). */
	timeMultiplier: z.number().positive().nullable().optional(),
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	availableTokens: z.number().nonnegative(),
	tokenDebt: z.number().nonnegative(),
	/**
	 * Unredeemed vouchers on the wallet owner's Billeroo company (ENP viewers only). Ending the
	 * session redeems `totalTokens` vouchers and is blocked when there aren't enough.
	 * Null when Billeroo is not configured or unreachable.
	 */
	billerooAvailableVouchers: z.number().int().nonnegative().nullable().optional(),
	/** Part of `availableTokens` from signup bonus / admin codes; spent before Billeroo vouchers. */
	bonusTokens: z.number().nonnegative().optional(),
	/** Paid Qredits waiting for AltPayNet approval (ENP viewers only). */
	pendingApprovalTokens: z.number().nonnegative().optional(),
	/** ENP viewer is on postpaid billing: a shortfall goes on the next statement instead of blocking. */
	postpaidActive: z.boolean().optional(),
	/** ENP viewer's postpaid billing is paused by an overdue statement (prepaid rules apply). */
	postpaidSuspended: z.boolean().optional(),
	/** What the session actually charged (ENP viewers, once charged); null before that. */
	charged: SessionQreditChargedSchema.nullable().optional(),
})

export type TokenPostpaidState = z.infer<typeof TokenPostpaidStateSchema>
export type TokenBalance = z.infer<typeof TokenBalanceSchema>
export type TokenLedgerEntry = z.infer<typeof TokenLedgerEntrySchema>
export type TokenOutstandingDebt = z.infer<typeof TokenOutstandingDebtSchema>
export type TokenListLedgerResult = z.infer<typeof TokenListLedgerResultSchema>
export type TokenApplyToQuoteInput = z.infer<typeof TokenApplyToQuoteInputSchema>
export type TokenApplyToQuoteResult = z.infer<typeof TokenApplyToQuoteResultSchema>
export type TokenRemoveFromQuoteInput = z.infer<typeof TokenRemoveFromQuoteInputSchema>
export type TokenRemoveFromQuoteResult = z.infer<typeof TokenRemoveFromQuoteResultSchema>
export type CreateTokenPurchaseInput = z.infer<typeof CreateTokenPurchaseInputSchema>
export type CreateTokenPurchaseResult = z.infer<typeof CreateTokenPurchaseResultSchema>
export type TokenPurchaseStatus = z.infer<typeof TokenPurchaseStatusSchema>
export type SessionTokenChargePreview = z.infer<typeof SessionTokenChargePreviewSchema>
export type SessionQreditCharged = z.infer<typeof SessionQreditChargedSchema>
export type TokenPurchaseChannel = z.infer<typeof TokenPurchaseChannelEnum>
export type ExternalTokenPurchaseProofStatus = z.infer<typeof ExternalTokenPurchaseProofStatusEnum>
export type ExternalTokenPurchaseSummary = z.infer<typeof ExternalTokenPurchaseSummarySchema>
export type OpenExternalTokenPurchase = z.infer<typeof OpenExternalTokenPurchaseSchema>
export type SubmitExternalTokenPurchaseProofInput = z.infer<
	typeof SubmitExternalTokenPurchaseProofInputSchema
>
export type RejectExternalTokenPurchaseInput = z.infer<
	typeof RejectExternalTokenPurchaseInputSchema
>
export type ConfirmExternalTokenPurchaseInput = z.infer<
	typeof ConfirmExternalTokenPurchaseInputSchema
>
export type ExternalTokenPurchaseProofUrl = z.infer<typeof ExternalTokenPurchaseProofUrlSchema>
export type AdminExternalTokenPurchaseFilter = z.infer<typeof AdminExternalTokenPurchaseFilterEnum>
export type AdminListExternalTokenPurchasesInput = z.infer<
	typeof AdminListExternalTokenPurchasesInputSchema
>
export type AdminExternalTokenPurchase = z.infer<typeof AdminExternalTokenPurchaseSchema>
export type AdminListExternalTokenPurchasesResult = z.infer<
	typeof AdminListExternalTokenPurchasesResultSchema
>

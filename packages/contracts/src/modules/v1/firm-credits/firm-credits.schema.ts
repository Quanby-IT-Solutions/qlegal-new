import { z } from "zod"

import { MeetingPaymentBrandsSchema } from "../appointments/appointments.schema.js"
import { PaymentSettlementFieldsSchema } from "../payments/payments.schema.js"
import { PaymentIntentStatusEnum } from "../shared/enums.js"

export const FirmWalletSchema = z.object({
	subOrgId: z.string().min(1),
	availableCredits: z.number().int(),
	creditsPerAppointment: z.number().int().positive(),
	coversClientPlatformFee: z.boolean(),
	updatedAt: z.string().optional(),
})

export const FirmWalletLedgerEntrySchema = z.object({
	id: z.string(),
	subOrgId: z.string(),
	amountCredits: z.number().int(),
	balanceAfterCredits: z.number().int(),
	entryType: z.enum(["top_up", "appointment_debit", "adjustment"]),
	appointmentId: z.string().nullable(),
	actorUserId: z.string().nullable(),
	createdAt: z.string(),
})

export const FirmCreditsSubOrgParamSchema = z.object({
	subOrgId: z.string().min(1),
})

export const FirmCreditsEnsureSchema = z.object({
	subOrgId: z.string().min(1),
})

export const FirmCreditsTopUpSchema = z.object({
	subOrgId: z.string().min(1),
	credits: z.number().int().positive(),
	note: z.string().max(500).optional(),
})

export const FirmCreditsListLedgerInputSchema = z.object({
	subOrgId: z.string().min(1),
	limit: z.coerce.number().int().positive().max(200).optional(),
})

export const FirmCreditsListMyLedgerInputSchema = z.object({
	limit: z.coerce.number().int().positive().max(200).optional(),
})

export const FirmCreditsListLedgerResultSchema = z.object({
	items: z.array(FirmWalletLedgerEntrySchema),
})

export const FirmCreditsMineSchema = z.object({
	subOrgId: z.string().nullable(),
	subOrgName: z.string().nullable(),
	wallet: FirmWalletSchema.nullable(),
	/** Whole appointments remaining at current creditsPerAppointment. */
	appointmentsRemaining: z.number().int().nonnegative(),
	lowBalance: z.boolean(),
})

export const FirmCreditTopUpRequestStatusSchema = z.enum([
	"pending_quote",
	"awaiting_payment",
	"payment_submitted",
	"completed",
	"rejected",
	"cancelled",
])

export const FirmCreditTopUpRequestSchema = z.object({
	id: z.string(),
	subOrgId: z.string(),
	subOrgName: z.string().nullable(),
	requestedByUserId: z.string(),
	requestedByName: z.string().nullable(),
	requestedByEmail: z.string().nullable(),
	requestedCredits: z.number().int().positive(),
	quotedCredits: z.number().int().positive().nullable(),
	note: z.string().nullable(),
	amountPhp: z.number().int().positive().nullable(),
	currency: z.string(),
	status: FirmCreditTopUpRequestStatusSchema,
	paymentIntentId: z.string().nullable(),
	paymentReference: z.string().nullable(),
	checkoutUrl: z.string().nullable(),
	quotedByUserId: z.string().nullable(),
	quotedAt: z.string().nullable(),
	reviewedByUserId: z.string().nullable(),
	reviewedAt: z.string().nullable(),
	rejectionReason: z.string().nullable(),
	fulfilledLedgerId: z.string().nullable(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const FirmCreditsRequestTopUpSchema = z.object({
	credits: z.number().int().positive(),
	note: z.string().max(500).optional(),
})

export const FirmCreditsRequestTopUpResultSchema = FirmCreditTopUpRequestSchema

export const FirmCreditsListMyTopUpRequestsInputSchema = z.object({
	limit: z.coerce.number().int().positive().max(100).optional(),
})

export const FirmCreditsListTopUpRequestsInputSchema = z.object({
	status: z
		.enum([
			"open",
			"all",
			"pending_quote",
			"awaiting_payment",
			"payment_submitted",
			"completed",
			"rejected",
			"cancelled",
		])
		.optional(),
	limit: z.coerce.number().int().positive().max(100).optional(),
})

export const FirmCreditsListTopUpRequestsResultSchema = z.object({
	items: z.array(FirmCreditTopUpRequestSchema),
})

export const FirmCreditsQuoteTopUpRequestSchema = z.object({
	requestId: z.string().min(1),
	/** PHP whole pesos the firm must pay. */
	amountPhp: z.number().int().positive(),
	/** Credits granted after payment (defaults to requested). */
	quotedCredits: z.number().int().positive().optional(),
	note: z.string().max(500).optional(),
})

export const FirmCreditsRejectTopUpRequestSchema = z.object({
	requestId: z.string().min(1),
	reason: z.string().min(1).max(500),
})

export const FirmCreditsTopUpRequestIdSchema = z.object({
	requestId: z.string().min(1),
})

export const FirmCreditsSubmitTopUpPaymentSchema = z.object({
	requestId: z.string().min(1),
	/** Bank transfer / invoice reference when paying offline. */
	paymentReference: z.string().min(1).max(200),
})

/** Online AltPayNet payment status for a priced firm credit top-up (CTC-parity). */
export const FirmCreditTopUpPaymentStatusSchema = z.object({
	requestId: z.string(),
	required: z.boolean(),
	credits: z.number().int().nonnegative(),
	totalFeePhp: z.number().int().nonnegative(),
	paid: z.boolean(),
	paymentIntentId: z.string().nullable(),
	status: PaymentIntentStatusEnum.nullable(),
	qrCode: z.string().nullable(),
	checkoutUrl: z.string().nullable(),
	paymentProvider: z.literal("tlpe").optional(),
	tlpeTestMode: z.boolean().optional(),
	selectedPaymentBrand: z.string().nullable().optional(),
	requestStatus: FirmCreditTopUpRequestStatusSchema,
	...PaymentSettlementFieldsSchema.shape,
})

export const FirmCreditsStartTopUpCheckoutInputSchema = FirmCreditsTopUpRequestIdSchema.extend({
	paymentOptionCode: z.string().min(1).optional(),
})

export const FirmCreditsStartTopUpCheckoutResultSchema = FirmCreditTopUpPaymentStatusSchema.extend({
	paymentIntentId: z.string(),
	status: PaymentIntentStatusEnum,
})

export const FirmCreditsTopUpPaymentBrandsSchema = MeetingPaymentBrandsSchema

export type FirmWallet = z.infer<typeof FirmWalletSchema>
export type FirmWalletLedgerEntry = z.infer<typeof FirmWalletLedgerEntrySchema>
export type FirmCreditsMine = z.infer<typeof FirmCreditsMineSchema>
export type FirmCreditTopUpRequest = z.infer<typeof FirmCreditTopUpRequestSchema>
export type FirmCreditTopUpRequestStatus = z.infer<typeof FirmCreditTopUpRequestStatusSchema>
export type FirmCreditTopUpPaymentStatus = z.infer<typeof FirmCreditTopUpPaymentStatusSchema>

import { z } from "zod"

import { PaymentIntentStatusEnum, PaymentSettlementStatusEnum } from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"

export const PaymentSettlementFieldsSchema = z.object({
	settlementStatus: PaymentSettlementStatusEnum.nullable().optional(),
	settlementDueAt: z.string().nullable().optional(),
	settledAt: z.string().nullable().optional(),
})

export const PaymentRefundFieldsSchema = z.object({
	refundedAt: z.string().nullable().optional(),
	refundReason: z.string().nullable().optional(),
	openRefundRequestStatus: z.enum(["pending_approval", "processing"]).nullable().optional(),
})

export const PaymentRefundRequestStatusEnum = z.enum([
	"pending_approval",
	"approved",
	"rejected",
	"processing",
	"completed",
	"failed",
])

export const PaymentRefundRequestSchema = z.object({
	id: z.string(),
	paymentIntentId: z.string(),
	appointmentId: z.string().nullable(),
	reason: z.string(),
	/** Requested refund amount (may be a partial of the original payment). */
	amountPhp: z.number().int().positive(),
	requestedByUserId: z.string(),
	status: PaymentRefundRequestStatusEnum,
	approvedByUserId: z.string().nullable(),
	approvedAt: z.string().nullable(),
	rejectedByUserId: z.string().nullable(),
	rejectedAt: z.string().nullable(),
	rejectionReason: z.string().nullable(),
	appointmentStatusBeforeCancel: z
		.enum(["pending", "quote_sent", "confirmed"])
		.nullable()
		.optional(),
	/** Original payment intent amount (not necessarily the refund amount). */
	paymentAmount: z.number().int(),
	paymentCurrency: z.string(),
	paymentStatus: z.string(),
	paymentProvider: z.string(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const PaymentIntentPurposeEnum = z.enum([
	"exam_retake",
	"meeting_session",
	"commission_hearing",
	"ctc_request",
	"enb_access_request",
	"cancellation_fee",
	"reschedule_fee",
	"token_purchase",
	"postpaid_statement",
	"recording_access_extension",
	"sub_org_token_allocation",
	"document_upload_limit",
	"wallet_topup",
	"other",
])

export const PaymentIntentSchema = z.object({
	id: z.string(),
	/** Linked appointment for meeting-session payment recovery actions. */
	appointmentId: z.string().nullable().optional(),
	userId: z.string(),
	/** Present on admin/accounting list responses when the payer is joined. */
	userName: z.string().nullable().optional(),
	userEmail: z.string().nullable().optional(),
	amount: z.number().int().min(0),
	currency: z.string().default("PHP"),
	status: PaymentIntentStatusEnum,
	description: z.string(),
	purpose: PaymentIntentPurposeEnum,
	provider: z.string(),
	referenceNumber: z.string().nullable(),
	paymentMethod: z.string().nullable(),
	paidAt: z.string().nullable(),
	paidViaAdminOverride: z.boolean(),
	consumedAt: z.string().nullable(),
	...PaymentSettlementFieldsSchema.shape,
	...PaymentRefundFieldsSchema.shape,
	...TimestampFields,
})

export const CreatePaymentIntentSchema = z
	.object({
		/**
		 * PMT-2: clients name a priced entity, never an amount/purpose/description.
		 * Token packs are priced server-side at ₱50 per token.
		 */
		entity: z.literal("token_pack"),
		tokenCount: z.number().int().min(1).max(1_000),
		currency: z.string().default("PHP").optional(),
	})
	.strict()

export const PaymentIdSchema = z.object({
	id: z.coerce.string(),
})

export type PaymentIntent = z.infer<typeof PaymentIntentSchema>
export type CreatePaymentIntent = z.infer<typeof CreatePaymentIntentSchema>
export type PaymentSettlementStatus = z.infer<typeof PaymentSettlementStatusEnum>
export type PaymentRefundRequest = z.infer<typeof PaymentRefundRequestSchema>

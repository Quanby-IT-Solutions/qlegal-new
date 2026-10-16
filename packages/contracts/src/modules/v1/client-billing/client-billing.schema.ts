import { z } from "zod"

import { ExternalPaymentDetailsSchema } from "../shared/external-payment.schema.js"

export const ClientBillingAccountStatusEnum = z.enum(["active", "suspended", "closed"])
export const ClientBillingChargeKindEnum = z.enum(["charge", "adjustment"])
export const ClientBillingStatementStatusEnum = z.enum([
	"issued",
	"partially_paid",
	"paid",
	"overdue",
	"void",
])
export const ClientBillingPaymentMethodEnum = z.enum([
	"gcash",
	"maya",
	"bank_transfer",
	"cash",
	"cheque",
	"other",
])
export const ClientBillingPaymentStatusEnum = z.enum(["submitted", "confirmed", "rejected"])

/** Why a client cannot be billed on a billing arrangement right now. */
export const ClientBillingIneligibleReasonEnum = z.enum([
	"no_account",
	"suspended",
	"closed",
	"overdue",
	"over_limit",
])

export const CLIENT_BILLING_PAYMENT_METHOD_LABELS: Record<
	z.infer<typeof ClientBillingPaymentMethodEnum>,
	string
> = {
	gcash: "GCash",
	maya: "Maya",
	bank_transfer: "Bank transfer",
	cash: "Cash",
	cheque: "Cheque",
	other: "Other",
}

export const CLIENT_BILLING_INELIGIBLE_REASON_LABELS: Record<
	z.infer<typeof ClientBillingIneligibleReasonEnum>,
	string
> = {
	no_account: "Client has no billing account with you",
	suspended: "Client's billing account is suspended",
	closed: "Client's billing account is closed",
	overdue: "Client has an overdue statement",
	over_limit: "Client's billing account is over its credit limit",
}

export const ClientBillingAccountSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	clientUserId: z.string(),
	clientName: z.string(),
	clientEmail: z.string().nullable(),
	status: ClientBillingAccountStatusEnum,
	termsDays: z.number().int(),
	creditLimitPhp: z.number().int().nullable(),
	notes: z.string().nullable(),
	/** Charges not yet on a statement. */
	unbilledPhp: z.number().int(),
	/** Unbilled charges plus unpaid statement balances. */
	outstandingPhp: z.number().int(),
	hasOverdueStatement: z.boolean(),
	pendingPaymentCount: z.number().int().nonnegative(),
	createdAt: z.string(),
})

export const ClientBillingChargeSchema = z.object({
	id: z.string(),
	accountId: z.string(),
	appointmentId: z.string().nullable(),
	documentReviewRequestId: z.string().nullable(),
	kind: ClientBillingChargeKindEnum,
	amountPhp: z.number().int(),
	description: z.string(),
	chargedAt: z.string(),
	statementId: z.string().nullable(),
	voidedAt: z.string().nullable(),
})

export const ClientBillingStatementSchema = z.object({
	id: z.string(),
	accountId: z.string(),
	periodStart: z.string(),
	periodEnd: z.string(),
	periodLabel: z.string(),
	/** Unpaid balance of earlier statements at issue time (informational, billed on those statements). */
	previousBalancePhp: z.number().int(),
	newChargesPhp: z.number().int(),
	paymentsPhp: z.number().int(),
	totalDuePhp: z.number().int(),
	/** totalDue - payments, never below zero. */
	balancePhp: z.number().int(),
	status: ClientBillingStatementStatusEnum,
	issuedAt: z.string(),
	dueAt: z.string(),
	paidAt: z.string().nullable(),
})

export const ClientBillingPaymentSchema = z.object({
	id: z.string(),
	accountId: z.string(),
	statementId: z.string(),
	amountPhp: z.number().int(),
	method: ClientBillingPaymentMethodEnum,
	referenceNo: z.string().nullable(),
	hasProof: z.boolean(),
	status: ClientBillingPaymentStatusEnum,
	rejectReason: z.string().nullable(),
	confirmedAt: z.string().nullable(),
	createdAt: z.string(),
})

export const ClientBillingAccountDetailSchema = z.object({
	account: ClientBillingAccountSchema,
	unbilledCharges: z.array(ClientBillingChargeSchema),
	statements: z.array(ClientBillingStatementSchema),
	payments: z.array(ClientBillingPaymentSchema),
})

export const ClientBillingStatementDetailSchema = z.object({
	account: ClientBillingAccountSchema,
	statement: ClientBillingStatementSchema,
	charges: z.array(ClientBillingChargeSchema),
	payments: z.array(ClientBillingPaymentSchema),
	/** ENP's saved GCash / Maya / bank details the client pays into. */
	enpPaymentDetails: ExternalPaymentDetailsSchema.nullable(),
})

export const ClientBillingEligibilitySchema = z.object({
	eligible: z.boolean(),
	reason: ClientBillingIneligibleReasonEnum.nullable(),
	account: ClientBillingAccountSchema.nullable(),
})

export const ClientBillingEligibleClientSchema = z.object({
	clientUserId: z.string(),
	name: z.string(),
	email: z.string().nullable(),
	hasAccount: z.boolean(),
})

export const ClientBillingAccountIdInputSchema = z.object({ accountId: z.string().min(1) })
export const ClientBillingStatementIdInputSchema = z.object({ statementId: z.string().min(1) })
export const ClientBillingPaymentIdInputSchema = z.object({ paymentId: z.string().min(1) })

export const ListClientBillingAccountsInputSchema = z.object({
	status: ClientBillingAccountStatusEnum.optional(),
})

export const ListClientBillingAccountsResultSchema = z.object({
	items: z.array(ClientBillingAccountSchema),
})

export const GrantClientBillingAccountInputSchema = z.object({
	clientUserId: z.string().min(1),
	termsDays: z.number().int().min(1).max(120).default(30),
	creditLimitPhp: z.number().int().positive().nullable().optional(),
	notes: z.string().trim().max(500).optional(),
})

export const UpdateClientBillingAccountInputSchema = z.object({
	accountId: z.string().min(1),
	status: ClientBillingAccountStatusEnum.optional(),
	termsDays: z.number().int().min(1).max(120).optional(),
	creditLimitPhp: z.number().int().positive().nullable().optional(),
	notes: z.string().trim().max(500).nullable().optional(),
})

export const ListClientBillingEligibleClientsInputSchema = z.object({
	search: z.string().trim().max(120).optional(),
})

export const ListClientBillingEligibleClientsResultSchema = z.object({
	items: z.array(ClientBillingEligibleClientSchema),
})

export const GetClientBillingEligibilityInputSchema = z.object({
	clientUserId: z.string().min(1),
	/** ENP the quote is from; defaults to the caller (set when a secretary sends the quote). */
	enpUserId: z.string().min(1).optional(),
})

export const AddClientBillingAdjustmentInputSchema = z.object({
	accountId: z.string().min(1),
	amountPhp: z
		.number()
		.int()
		.refine(v => v !== 0, "Amount cannot be zero"),
	description: z.string().trim().min(1).max(200),
})

export const RejectClientBillingPaymentInputSchema = z.object({
	paymentId: z.string().min(1),
	reason: z.string().trim().min(1).max(500),
})

export const RecordClientBillingPaymentInputSchema = z.object({
	statementId: z.string().min(1),
	amountPhp: z.number().int().positive(),
	method: ClientBillingPaymentMethodEnum,
	referenceNo: z.string().trim().max(100).optional(),
})

export const ListMyClientBillingStatementsInputSchema = z.object({
	accountId: z.string().min(1).optional(),
})

export const ListMyClientBillingStatementsResultSchema = z.object({
	items: z.array(
		ClientBillingStatementSchema.extend({
			enpName: z.string(),
		})
	),
})

export const SubmitClientBillingPaymentInputSchema = z.object({
	statementId: z.string().min(1),
	amountPhp: z.number().int().positive(),
	method: z.enum(["gcash", "maya", "bank_transfer"]),
	proofFileObjectId: z.string().min(1),
	referenceNo: z.string().trim().min(1).max(100),
})

export const ClientBillingPaymentProofUrlSchema = z.object({
	url: z.string(),
	mimeType: z.string().nullable(),
})

export type ClientBillingAccountStatus = z.infer<typeof ClientBillingAccountStatusEnum>
export type ClientBillingChargeKind = z.infer<typeof ClientBillingChargeKindEnum>
export type ClientBillingStatementStatus = z.infer<typeof ClientBillingStatementStatusEnum>
export type ClientBillingPaymentMethod = z.infer<typeof ClientBillingPaymentMethodEnum>
export type ClientBillingPaymentStatus = z.infer<typeof ClientBillingPaymentStatusEnum>
export type ClientBillingIneligibleReason = z.infer<typeof ClientBillingIneligibleReasonEnum>
export type ClientBillingAccount = z.infer<typeof ClientBillingAccountSchema>
export type ClientBillingCharge = z.infer<typeof ClientBillingChargeSchema>
export type ClientBillingStatement = z.infer<typeof ClientBillingStatementSchema>
export type ClientBillingPayment = z.infer<typeof ClientBillingPaymentSchema>
export type ClientBillingAccountDetail = z.infer<typeof ClientBillingAccountDetailSchema>
export type ClientBillingStatementDetail = z.infer<typeof ClientBillingStatementDetailSchema>
export type ClientBillingEligibility = z.infer<typeof ClientBillingEligibilitySchema>
export type ClientBillingEligibleClient = z.infer<typeof ClientBillingEligibleClientSchema>
export type ListClientBillingAccountsInput = z.infer<typeof ListClientBillingAccountsInputSchema>
export type GrantClientBillingAccountInput = z.infer<typeof GrantClientBillingAccountInputSchema>
export type UpdateClientBillingAccountInput = z.infer<typeof UpdateClientBillingAccountInputSchema>
export type ListClientBillingEligibleClientsInput = z.infer<
	typeof ListClientBillingEligibleClientsInputSchema
>
export type AddClientBillingAdjustmentInput = z.infer<typeof AddClientBillingAdjustmentInputSchema>
export type RejectClientBillingPaymentInput = z.infer<typeof RejectClientBillingPaymentInputSchema>
export type RecordClientBillingPaymentInput = z.infer<typeof RecordClientBillingPaymentInputSchema>
export type ListMyClientBillingStatementsInput = z.infer<
	typeof ListMyClientBillingStatementsInputSchema
>
export type ListMyClientBillingStatementsResult = z.infer<
	typeof ListMyClientBillingStatementsResultSchema
>
export type SubmitClientBillingPaymentInput = z.infer<typeof SubmitClientBillingPaymentInputSchema>
export type ClientBillingPaymentProofUrl = z.infer<typeof ClientBillingPaymentProofUrlSchema>

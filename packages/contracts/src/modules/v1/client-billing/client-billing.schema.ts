import { z } from "zod"

export const ClientBillingAccountStatusEnum = z.enum(["active", "suspended", "closed"])
export const ClientBillingChargeKindEnum = z.enum(["charge", "adjustment", "retainer_usage"])
export const ClientBillingStatementStatusEnum = z.enum(["issued", "void"])
export const ClientBillingRetainerStatusEnum = z.enum(["active", "ended"])

/** Why a client cannot use a billing arrangement right now. */
export const ClientBillingIneligibleReasonEnum = z.enum(["no_account", "suspended", "closed"])

export const CLIENT_BILLING_INELIGIBLE_REASON_LABELS: Record<
	z.infer<typeof ClientBillingIneligibleReasonEnum>,
	string
> = {
	no_account: "Client has no billing account with you",
	suspended: "Client's billing account is suspended",
	closed: "Client's billing account is closed",
}

export const ClientBillingRetainerSchema = z.object({
	id: z.string(),
	accountId: z.string(),
	monthlyAmountPhp: z.number().int().positive(),
	coverage: z.string(),
	startsAt: z.string(),
	endsAt: z.string().nullable(),
	status: ClientBillingRetainerStatusEnum,
	/** Document fees drawn against this retainer in the current Manila month. */
	usedPhp: z.number().int().nonnegative().default(0),
	/** monthlyAmountPhp − usedPhp for the current Manila month. */
	remainingPhp: z.number().int().nonnegative().default(0),
})

export const ClientBillingAccountSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	clientUserId: z.string(),
	clientName: z.string(),
	clientEmail: z.string().nullable(),
	status: ClientBillingAccountStatusEnum,
	termsDays: z.number().int(),
	/** Optional company / organization label for this billing relationship. */
	companyName: z.string().nullable().default(null),
	notes: z.string().nullable(),
	/** Outside fees accepted but not yet on a statement. */
	arrangementUnbilledPhp: z.number().int().nonnegative(),
	/** Always ₱0. The client does not pay this account on the platform. */
	platformDuePhp: z.literal(0),
	/** The retainer currently in force, if the ENP has set one. */
	activeRetainer: ClientBillingRetainerSchema.nullable(),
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
})

export const ClientBillingStatementSchema = z.object({
	id: z.string(),
	accountId: z.string(),
	periodStart: z.string(),
	periodEnd: z.string(),
	periodLabel: z.string(),
	/** Fees paid outside QLegal and listed on this statement. */
	arrangementPhp: z.number().int().nonnegative(),
	/** Always ₱0. */
	platformDuePhp: z.literal(0),
	status: ClientBillingStatementStatusEnum,
	issuedAt: z.string(),
})

export const ClientBillingAccountDetailSchema = z.object({
	account: ClientBillingAccountSchema,
	/** Active agreement first, then older ones. */
	retainers: z.array(ClientBillingRetainerSchema),
	unbilledCharges: z.array(ClientBillingChargeSchema),
	statements: z.array(ClientBillingStatementSchema),
})

export const ClientBillingStatementDetailSchema = z.object({
	account: ClientBillingAccountSchema,
	statement: ClientBillingStatementSchema,
	charges: z.array(ClientBillingChargeSchema),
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

export const ListClientBillingAccountsInputSchema = z.object({
	status: ClientBillingAccountStatusEnum.optional(),
})

export const ListClientBillingAccountsResultSchema = z.object({
	items: z.array(ClientBillingAccountSchema),
})

export const GrantClientBillingAccountInputSchema = z.object({
	clientUserId: z.string().min(1),
	termsDays: z.number().int().min(1).max(120).default(30),
	companyName: z.string().trim().max(200).optional(),
	notes: z.string().trim().max(500).optional(),
})

export const SetClientBillingRetainerInputSchema = z.object({
	accountId: z.string().min(1),
	monthlyAmountPhp: z.number().int().min(1),
	coverage: z.string().trim().min(1).max(500),
	/** Calendar date the agreement starts (YYYY-MM-DD), Asia/Manila. */
	startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	/** When set, updates the billing account company label. */
	companyName: z.string().trim().max(200).optional(),
})

export const EndClientBillingRetainerInputSchema = z.object({
	accountId: z.string().min(1),
})

export const UpdateClientBillingAccountInputSchema = z.object({
	accountId: z.string().min(1),
	status: ClientBillingAccountStatusEnum.optional(),
	termsDays: z.number().int().min(1).max(120).optional(),
	companyName: z.string().trim().max(200).nullable().optional(),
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

export const ListMyClientBillingStatementsInputSchema = z.object({
	accountId: z.string().min(1).optional(),
})

export const ListMyClientBillingStatementsResultSchema = z.object({
	items: z.array(ClientBillingStatementSchema.extend({ enpName: z.string() })),
})

export type ClientBillingRetainerStatus = z.infer<typeof ClientBillingRetainerStatusEnum>
export type ClientBillingRetainer = z.infer<typeof ClientBillingRetainerSchema>
export type SetClientBillingRetainerInput = z.infer<typeof SetClientBillingRetainerInputSchema>
export type EndClientBillingRetainerInput = z.infer<typeof EndClientBillingRetainerInputSchema>
export type ClientBillingAccountStatus = z.infer<typeof ClientBillingAccountStatusEnum>
export type ClientBillingChargeKind = z.infer<typeof ClientBillingChargeKindEnum>
export type ClientBillingStatementStatus = z.infer<typeof ClientBillingStatementStatusEnum>
export type ClientBillingIneligibleReason = z.infer<typeof ClientBillingIneligibleReasonEnum>
export type ClientBillingAccount = z.infer<typeof ClientBillingAccountSchema>
export type ClientBillingCharge = z.infer<typeof ClientBillingChargeSchema>
export type ClientBillingStatement = z.infer<typeof ClientBillingStatementSchema>
export type ClientBillingAccountDetail = z.infer<typeof ClientBillingAccountDetailSchema>
export type ClientBillingStatementDetail = z.infer<typeof ClientBillingStatementDetailSchema>
export type ClientBillingEligibility = z.infer<typeof ClientBillingEligibilitySchema>
export type ClientBillingEligibleClient = z.infer<typeof ClientBillingEligibleClientSchema>
export type ListClientBillingAccountsInput = z.infer<typeof ListClientBillingAccountsInputSchema>
export type ListClientBillingAccountsResult = z.infer<typeof ListClientBillingAccountsResultSchema>
export type GrantClientBillingAccountInput = z.infer<typeof GrantClientBillingAccountInputSchema>
export type UpdateClientBillingAccountInput = z.infer<typeof UpdateClientBillingAccountInputSchema>
export type ListClientBillingEligibleClientsInput = z.infer<
	typeof ListClientBillingEligibleClientsInputSchema
>
export type ListClientBillingEligibleClientsResult = z.infer<
	typeof ListClientBillingEligibleClientsResultSchema
>
export type GetClientBillingEligibilityInput = z.infer<typeof GetClientBillingEligibilityInputSchema>
export type ListMyClientBillingStatementsInput = z.infer<
	typeof ListMyClientBillingStatementsInputSchema
>
export type ListMyClientBillingStatementsResult = z.infer<
	typeof ListMyClientBillingStatementsResultSchema
>

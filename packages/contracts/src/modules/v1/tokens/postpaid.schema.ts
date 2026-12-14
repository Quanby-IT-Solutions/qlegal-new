import { z } from "zod"

export const PostpaidStatementStatusEnum = z.enum([
	"pending_issue",
	"issued",
	"overdue",
	"paid",
	"settled",
	"void",
])

export const PostpaidBillingScopeEnum = z.enum(["personal", "firm"])

export const PostpaidStatementEnpBreakdownSchema = z.object({
	userId: z.string(),
	usageTokens: z.number().int().nonnegative(),
})

export const PostpaidStatementSchema = z.object({
	id: z.string(),
	userId: z.string(),
	workspaceSubOrgId: z.string(),
	/** personal = ENP wallet bill; firm = firm-admin bill for firm-workspace ENP usage. */
	billingScope: PostpaidBillingScopeEnum.default("personal"),
	periodStart: z.string(),
	periodEnd: z.string(),
	periodLabel: z.string(),
	usageTokens: z.number().int(),
	/** Net pesos before VAT. */
	subtotalPhp: z.number().int().nonnegative(),
	/** 12% VAT on subtotalPhp. */
	vatPhp: z.number().int().nonnegative(),
	/** VAT-inclusive total owed. */
	amountPhp: z.number().int(),
	/** Pesos already confirmed from bank-transfer proofs. */
	amountPaidPhp: z.number().int().nonnegative(),
	/** amountPhp − amountPaidPhp; what is still owed. */
	amountRemainingPhp: z.number().int().nonnegative(),
	status: PostpaidStatementStatusEnum,
	/** Firm bills: per-ENP usage rolled into this statement. */
	byEnp: z.array(PostpaidStatementEnpBreakdownSchema).optional(),
	billerooInvoiceReference: z.string().nullable(),
	paymentIntentId: z.string().nullable().optional(),
	externalPayment: z
		.object({
			proofStatus: z.enum(["awaiting_proof", "submitted", "rejected", "confirmed"]),
			referenceNo: z.string().nullable(),
			proofSubmittedAt: z.string().nullable(),
			rejectionReason: z.string().nullable(),
			hasProof: z.boolean(),
		})
		.nullable()
		.optional(),
	issuedAt: z.string().nullable(),
	dueAt: z.string().nullable(),
	paidAt: z.string().nullable(),
	settledAt: z.string().nullable(),
	createdAt: z.string(),
	/**
	 * Pesos carried from a prior open statement (e.g. unpaid VAT shortfall after a
	 * partial bank payment). Shown on View usage so the ENP sees why the total is higher.
	 */
	priorPeriodCarryover: z
		.object({
			amountPhp: z.number().int().positive(),
			note: z.string().nullable(),
			period: z.string().nullable(),
			fromStatementId: z.string().nullable(),
			bankReferenceNo: z.string().nullable(),
		})
		.nullable()
		.optional(),
})

export const PostpaidReloadRequestStatusEnum = z.enum([
	"pending",
	"approved",
	"rejected",
	"cancelled",
])

export const PostpaidReloadRequestSchema = z.object({
	id: z.string(),
	userId: z.string(),
	workspaceSubOrgId: z.string(),
	requestedTokens: z.number().int().positive(),
	approvedTokens: z.number().int().nullable(),
	status: PostpaidReloadRequestStatusEnum,
	limitBeforeTokens: z.number().int().nullable(),
	limitAfterTokens: z.number().int().nullable(),
	decidedAt: z.string().nullable(),
	rejectedReason: z.string().nullable(),
	createdAt: z.string(),
})

export const PostpaidSummarySchema = z.object({
	/**
	 * Module on and the caller can use postpaid surfaces
	 * (ENP, or firm admin viewing firm-workspace billing).
	 */
	enabled: z.boolean(),
	/** Enabled and not suspended: spends can go past the balance. */
	active: z.boolean(),
	/**
	 * Platform-wide: payers may start paying open monthly statements (bank transfer / Billeroo).
	 * Independent of `enabled` / `active` — usage stays visible when this is false.
	 */
	statementPaymentsEnabled: z.boolean(),
	/** personal workspace bill vs firm-admin bill for firm-workspace usage. */
	billingScope: PostpaidBillingScopeEnum.default("personal"),
	/**
	 * Whether the caller may start payment on `openStatement`.
	 * False for firm ENPs on firm-scoped bills (firm admin pays).
	 */
	canPayOpenStatement: z.boolean().default(true),
	suspended: z.boolean(),
	suspendedAt: z.string().nullable(),
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	unbilledTokens: z.number(),
	/** Net unbilled pesos (before VAT). */
	unbilledPhp: z.number().int(),
	/** Estimated 12% VAT on unbilled usage. */
	unbilledVatPhp: z.number().int().nonnegative(),
	/** unbilledPhp + unbilledVatPhp. */
	unbilledTotalPhp: z.number().int().nonnegative(),
	currentPeriodStart: z.string(),
	currentPeriodEnd: z.string(),
	currentPeriodLabel: z.string(),
	/** Manila calendar day of the month invoices are due (typically the issue month). */
	dueDayOfMonth: z.number().int().min(1).max(28),
	openStatement: PostpaidStatementSchema.nullable(),
	/** Most postpaid Qredits that may be owed before new spends are blocked. */
	creditLimitTokens: z.number().nonnegative(),
	/** Unbilled usage plus unpaid statements. Allows 1-decimal OFW promo amounts. */
	outstandingTokens: z.number().nonnegative(),
	remainingTokens: z.number().nonnegative(),
	/** Outstanding is at least 80% of the limit. */
	nearLimit: z.boolean(),
	/** Reload request waiting on a super admin, if any. */
	pendingReloadRequest: PostpaidReloadRequestSchema.nullable(),
})

export const ListPostpaidStatementsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(12),
	offset: z.coerce.number().int().min(0).default(0),
})

/** Period dropdown entry: billed statement or free-only usage month. */
export const PostpaidPeriodOptionSchema = z.object({
	kind: z.enum(["statement", "usage"]),
	/** Statement id when kind=statement; Manila month key `YYYY-MM` when kind=usage. */
	id: z.string().min(1),
	periodStart: z.string(),
	periodEnd: z.string(),
	periodLabel: z.string(),
	/** VAT-inclusive statement total; null for free-only usage months. */
	amountPhp: z.number().int().nullable(),
	/** Free/bonus Qredits consumed in a usage-only month. Allows 1-decimal amounts. */
	freeTokens: z.number().nonnegative().optional(),
	/**
	 * personal = ENP wallet; firm = firm-workspace bill (admin ENP usage may list the
	 * member's share). Defaults to personal for self-serve periods.
	 */
	billingScope: PostpaidBillingScopeEnum.default("personal"),
})

export const ListPostpaidStatementsResultSchema = z.object({
	items: z.array(PostpaidStatementSchema),
	/** Statements plus free-only months, newest first. */
	periods: z.array(PostpaidPeriodOptionSchema),
	total: z.number().int(),
})

export const PostpaidWaiveRequestStatusEnum = z.enum([
	"pending",
	"approved",
	"rejected",
	"cancelled",
])

export const PostpaidUsageItemSchema = z.object({
	id: z.string(),
	createdAt: z.string(),
	entryType: z.string(),
	chargeLabel: z.string(),
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	totalTokens: z.number(),
	postpaidTokens: z.number(),
	coveredByBalanceTokens: z.number(),
	postpaidPhp: z.number().int(),
	appointmentId: z.string().nullable(),
	appointmentTitle: z.string().nullable(),
	appointmentScheduledAt: z.string().nullable(),
	clientName: z.string().nullable(),
	/** Latest waive status for this ledger row; null when never requested. */
	waiveStatus: PostpaidWaiveRequestStatusEnum.nullable().default(null),
	waiveRequestId: z.string().nullable().default(null),
	/** ENP may create a waive request for this row's open postpaid debt. */
	canRequestWaive: z.boolean().default(false),
})

export const PostpaidUsageSubtotalSchema = z.object({
	entryType: z.string(),
	chargeLabel: z.string(),
	count: z.number().int(),
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	postpaidTokens: z.number(),
	postpaidPhp: z.number().int(),
	/** Free/bonus Qredits in this charge type. */
	coveredByBalanceTokens: z.number().nonnegative().default(0),
})

export const ListPostpaidUsageInputSchema = z.object({
	/** Omit for the current unbilled period. */
	statementId: z.string().min(1).optional(),
	/** Free-only Manila month `YYYY-MM` (mutually exclusive with statementId). */
	periodKey: z
		.string()
		.regex(/^\d{4}-\d{2}$/)
		.optional(),
	/** `createdAt` of the last item from the previous page. */
	cursor: z.string().optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
})

export const ListPostpaidUsageResultSchema = z.object({
	statement: PostpaidStatementSchema.nullable(),
	periodStart: z.string(),
	periodEnd: z.string(),
	periodLabel: z.string(),
	/** All consumed Qredits (postpaid + free cover). Allows 1-decimal OFW promo amounts. */
	totalTokens: z.number(),
	/** Billable postpaid pesos only. */
	totalPhp: z.number().int(),
	/** Free/bonus Qredits in this period. */
	freeTokens: z.number().nonnegative().default(0),
	subtotals: z.array(PostpaidUsageSubtotalSchema),
	items: z.array(PostpaidUsageItemSchema),
	nextCursor: z.string().nullable(),
})

export const ExportPostpaidStatementInputSchema = z.object({
	statementId: z.string().min(1),
})

export const ExportPostpaidStatementResultSchema = z.object({
	filename: z.string(),
	csv: z.string(),
})

export const ExportPostpaidStatementPdfResultSchema = z.object({
	filename: z.string(),
	pdfBase64: z.string().min(1),
})

export const AdminListPostpaidStatementsInputSchema = z.object({
	status: PostpaidStatementStatusEnum.optional(),
	userId: z.string().min(1).optional(),
	/** ENP name or email. */
	search: z.string().max(200).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
	offset: z.coerce.number().int().min(0).default(0),
})

/** Accounting/admin: monthly periods for one ENP (same shape as self-serve list). */
export const AdminListEnpPostpaidPeriodsInputSchema = z.object({
	userId: z.string().min(1),
	limit: z.coerce.number().int().min(1).max(100).default(24),
	offset: z.coerce.number().int().min(0).default(0),
})

/** Accounting/admin: itemized usage for one ENP period. */
export const AdminListEnpPostpaidUsageInputSchema = ListPostpaidUsageInputSchema.extend({
	userId: z.string().min(1),
	/**
	 * For free-only `periodKey` months: which workspace to read. Firm statements are
	 * resolved by id (UUID) without this. Default personal.
	 */
	billingScope: PostpaidBillingScopeEnum.optional().default("personal"),
})

/** Accounting/admin: export a statement belonging to a specific ENP. */
export const AdminExportEnpPostpaidStatementInputSchema = z.object({
	userId: z.string().min(1),
	statementId: z.string().min(1),
})

/** Bank-transfer proof linked to a postpaid statement (confirmed log and/or open intent). */
export const AdminPostpaidBankProofSchema = z.object({
	paymentIntentId: z.string().min(1),
	referenceNo: z.string().nullable(),
	/** Confirmed pesos from this transfer; null for an open/unconfirmed proof. */
	amountPhp: z.number().int().nonnegative().nullable(),
	confirmedAt: z.string().nullable(),
	hasProof: z.boolean(),
})

export const AdminPostpaidStatementSchema = PostpaidStatementSchema.extend({
	enpName: z.string(),
	enpEmail: z.string(),
	/** The wallet's effective postpaid limit. */
	creditLimitTokens: z.number().nonnegative(),
	/** True when the wallet uses the platform default limit. */
	isDefaultLimit: z.boolean(),
	/** Bank-transfer proofs toward this monthly bill (newest last). */
	bankProofs: z.array(AdminPostpaidBankProofSchema).default([]),
	/**
	 * Per-row actions (T-008 R7). `markPaid` is false once the statement is paid, settled or
	 * void, so the button is hidden rather than disabled.
	 */
	actions: z.object({ markPaid: z.boolean() }).default({ markPaid: false }),
})

export const AdminListPostpaidStatementsResultSchema = z.object({
	items: z.array(AdminPostpaidStatementSchema),
	total: z.number().int(),
})

export const AdminPostpaidStatementActionInputSchema = z.object({
	statementId: z.string().min(1),
	note: z.string().max(500).optional(),
})

/**
 * Mark paid (T-008 §3.3). `expectedStatus` is the status the admin saw; a different current
 * status is a `CONFLICT` whose `data.currentStatus` carries the new one.
 */
export const AdminMarkPostpaidStatementPaidInputSchema =
	AdminPostpaidStatementActionInputSchema.extend({
		expectedStatus: PostpaidStatementStatusEnum,
	})

/** `CONFLICT` data for post-paid mark-paid and waive decisions. */
export const AdminPostpaidConflictSchema = z.object({ currentStatus: z.string() })

export const AdminLiftPostpaidSuspensionInputSchema = z.object({
	userId: z.string().min(1),
	workspaceSubOrgId: z.string().min(1),
})

export const AdminLiftPostpaidSuspensionResultSchema = z.object({
	lifted: z.boolean(),
})

export const POSTPAID_CREDIT_LIMIT_MAX_TOKENS = 100_000

export const AdminSetPostpaidCreditLimitInputSchema = z.object({
	userId: z.string().min(1),
	workspaceSubOrgId: z.string().min(1),
	/** Null resets the wallet to the platform default. */
	creditLimitTokens: z.number().int().min(0).max(POSTPAID_CREDIT_LIMIT_MAX_TOKENS).nullable(),
})

export const AdminSetPostpaidCreditLimitResultSchema = z.object({
	creditLimitTokens: z.number().int().nonnegative(),
	isDefaultLimit: z.boolean(),
})

export const PostpaidDefaultCreditLimitSchema = z.object({
	creditLimitTokens: z.number().int().min(0).max(POSTPAID_CREDIT_LIMIT_MAX_TOKENS),
})

export const CreatePostpaidReloadRequestInputSchema = z.object({
	requestedTokens: z.number().int().min(1).max(POSTPAID_CREDIT_LIMIT_MAX_TOKENS),
})

export const PostpaidReloadRequestIdInputSchema = z.object({
	requestId: z.string().min(1),
})

export const OpenPostpaidReloadRequestSchema = z.object({
	request: PostpaidReloadRequestSchema.nullable(),
})

export const AdminListPostpaidReloadRequestsInputSchema = z.object({
	status: PostpaidReloadRequestStatusEnum.optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
	offset: z.coerce.number().int().min(0).default(0),
})

export const AdminPostpaidReloadRequestSchema = PostpaidReloadRequestSchema.extend({
	enpName: z.string(),
	enpEmail: z.string(),
	/** The wallet's effective postpaid limit right now. */
	creditLimitTokens: z.number().nonnegative(),
	/** Unbilled usage plus unpaid statements right now. Allows 1-decimal amounts. */
	outstandingTokens: z.number().nonnegative(),
})

export const AdminListPostpaidReloadRequestsResultSchema = z.object({
	items: z.array(AdminPostpaidReloadRequestSchema),
	total: z.number().int(),
})

export const AdminApprovePostpaidReloadRequestInputSchema = z.object({
	requestId: z.string().min(1),
	/** Defaults to the requested amount. */
	approvedTokens: z.number().int().min(1).max(POSTPAID_CREDIT_LIMIT_MAX_TOKENS).optional(),
})

export const AdminRejectPostpaidReloadRequestInputSchema = z.object({
	requestId: z.string().min(1),
	reason: z.string().trim().min(1).max(500),
})

export const PostpaidWaiveRequestSchema = z.object({
	id: z.string(),
	userId: z.string(),
	workspaceSubOrgId: z.string(),
	ledgerEntryId: z.string(),
	/** Allows 1-decimal OFW promo amounts (e.g. 2.5). */
	requestedTokens: z.number().positive(),
	status: PostpaidWaiveRequestStatusEnum,
	reason: z.string(),
	/** ENP asserts they already refunded the client out-of-band. */
	enpRefundedClient: z.boolean(),
	/** Proof file when `enpRefundedClient` is true. */
	refundProofFileObjectId: z.string().nullable(),
	decidedAt: z.string().nullable(),
	/** Admin remarks when approved (shown to the ENP). */
	approvedReason: z.string().nullable(),
	rejectedReason: z.string().nullable(),
	createdAt: z.string(),
})

export const CreatePostpaidWaiveRequestInputSchema = z
	.object({
		ledgerEntryId: z.string().min(1),
		reason: z.string().trim().min(1).max(500),
		enpRefundedClient: z.boolean().default(false),
		refundProofFileObjectId: z.string().min(1).optional(),
	})
	.refine(v => !v.enpRefundedClient || Boolean(v.refundProofFileObjectId), {
		message: "Proof of refund payment is required when the ENP has refunded the client.",
		path: ["refundProofFileObjectId"],
	})

export const PostpaidWaiveRequestIdInputSchema = z.object({
	requestId: z.string().min(1),
})

/** Manila calendar month `YYYY-MM`, or `"all"` for no decidedAt month filter. */
export const AdminPostpaidWaiveRequestsMonthKeySchema = z.union([
	z.literal("all"),
	z.string().regex(/^\d{4}-\d{2}$/),
])

export const AdminListPostpaidWaiveRequestsInputSchema = z.object({
	status: PostpaidWaiveRequestStatusEnum.optional(),
	/** Scope to one ENP (per-ENP waive history). */
	userId: z.string().min(1).optional(),
	/** Filter by when the request was decided (approved/rejected). Pending rows are excluded when set. */
	monthKey: AdminPostpaidWaiveRequestsMonthKeySchema.default("all"),
	/** ENP name/email, client name, or appointment title. */
	search: z.string().max(200).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
	offset: z.coerce.number().int().min(0).default(0),
})

export const AdminPostpaidWaiveRequestSchema = PostpaidWaiveRequestSchema.extend({
	enpName: z.string(),
	enpEmail: z.string(),
	chargeLabel: z.string(),
	entryType: z.string(),
	appointmentId: z.string().nullable(),
	appointmentTitle: z.string().nullable(),
	clientName: z.string().nullable(),
	postpaidPhp: z.number().int().nonnegative(),
	ledgerCreatedAt: z.string(),
	/** Linked statement status when the charge is already on a monthly bill. */
	statementStatus: PostpaidStatementStatusEnum.nullable(),
})

export const AdminListPostpaidWaiveRequestsResultSchema = z.object({
	items: z.array(AdminPostpaidWaiveRequestSchema),
	total: z.number().int(),
	/** Distinct Manila `YYYY-MM` keys from decided requests, newest first. */
	months: z.array(z.string()),
	/** Present when `userId` was requested — ENP identity even if the list is empty. */
	enp: z
		.object({
			id: z.string(),
			name: z.string(),
			email: z.string(),
		})
		.nullable()
		.optional(),
})

export const AdminPostpaidWaiveRequestDetailSchema = z.object({
	request: AdminPostpaidWaiveRequestSchema.extend({
		statementId: z.string().nullable(),
		statementNumber: z.string().nullable(),
	}),
	/** One-line auto-review summary for the drawer header. */
	reviewSummary: z.string(),
	appointment: z
		.object({
			id: z.string(),
			title: z.string(),
			status: z.string(),
			purpose: z.enum(["notarization", "consultation"]),
			scheduledAt: z.string(),
			durationMinutes: z.number().int(),
			cancelledBy: z.string().nullable(),
			cancelReasonCode: z.string().nullable(),
			cancelReasonText: z.string().nullable(),
			enpName: z.string().nullable(),
			clientName: z.string().nullable(),
			clientEmail: z.string().nullable(),
			/** Closest stored proxy for cancellation time (no cancelled_at column). */
			updatedAt: z.string(),
		})
		.nullable(),
	sessionRoom: z
		.object({
			startedAt: z.string(),
			endedAt: z.string().nullable(),
			hasRecording: z.boolean(),
		})
		.nullable(),
	participants: z.array(
		z.object({
			name: z.string().nullable(),
			role: z.string(),
			joinedAt: z.string(),
			leftAt: z.string().nullable(),
			minutes: z.number().int().nullable(),
		})
	),
	charges: z.array(
		z.object({
			ledgerEntryId: z.string(),
			entryType: z.string(),
			label: z.string(),
			tokens: z.number().int(),
			php: z.number().int(),
			createdAt: z.string(),
			isWaiveTarget: z.boolean(),
		})
	),
	otherWaiveRequests: z.array(
		z.object({
			id: z.string(),
			status: PostpaidWaiveRequestStatusEnum,
			requestedTokens: z.number().int(),
			chargeLabel: z.string(),
			createdAt: z.string(),
		})
	),
})

export const AdminApprovePostpaidWaiveRequestInputSchema = z.object({
	requestId: z.string().min(1),
	/** Admin remarks shown to the ENP. */
	reason: z.string().trim().min(1).max(500),
	/** CAS (T-008 §3.3): the request must still be pending. */
	expectedStatus: z.literal("pending"),
})

export const AdminRejectPostpaidWaiveRequestInputSchema = z.object({
	requestId: z.string().min(1),
	reason: z.string().trim().min(1).max(500),
	/** CAS (T-008 §3.3): the request must still be pending. */
	expectedStatus: z.literal("pending"),
})

export type PostpaidWaiveRequestStatus = z.infer<typeof PostpaidWaiveRequestStatusEnum>
export type PostpaidWaiveRequest = z.infer<typeof PostpaidWaiveRequestSchema>
export type AdminPostpaidWaiveRequest = z.infer<typeof AdminPostpaidWaiveRequestSchema>
export type AdminListPostpaidWaiveRequestsInput = z.infer<
	typeof AdminListPostpaidWaiveRequestsInputSchema
>
export type AdminListPostpaidWaiveRequestsResult = z.infer<
	typeof AdminListPostpaidWaiveRequestsResultSchema
>
export type AdminPostpaidWaiveRequestDetail = z.infer<typeof AdminPostpaidWaiveRequestDetailSchema>
export type PostpaidReloadRequestStatus = z.infer<typeof PostpaidReloadRequestStatusEnum>
export type PostpaidReloadRequest = z.infer<typeof PostpaidReloadRequestSchema>
export type AdminPostpaidReloadRequest = z.infer<typeof AdminPostpaidReloadRequestSchema>
export type AdminListPostpaidReloadRequestsInput = z.infer<
	typeof AdminListPostpaidReloadRequestsInputSchema
>
export type AdminListPostpaidReloadRequestsResult = z.infer<
	typeof AdminListPostpaidReloadRequestsResultSchema
>
export type PostpaidStatementStatus = z.infer<typeof PostpaidStatementStatusEnum>
export type PostpaidStatement = z.infer<typeof PostpaidStatementSchema>
export type PostpaidSummary = z.infer<typeof PostpaidSummarySchema>
export type ListPostpaidStatementsResult = z.infer<typeof ListPostpaidStatementsResultSchema>
export type PostpaidPeriodOption = z.infer<typeof PostpaidPeriodOptionSchema>
export type PostpaidUsageItem = z.infer<typeof PostpaidUsageItemSchema>
export type PostpaidUsageSubtotal = z.infer<typeof PostpaidUsageSubtotalSchema>
export type ListPostpaidUsageInput = z.infer<typeof ListPostpaidUsageInputSchema>
export type ListPostpaidUsageResult = z.infer<typeof ListPostpaidUsageResultSchema>
export type AdminPostpaidBankProof = z.infer<typeof AdminPostpaidBankProofSchema>
export type AdminPostpaidStatement = z.infer<typeof AdminPostpaidStatementSchema>
export type AdminListPostpaidStatementsInput = z.infer<
	typeof AdminListPostpaidStatementsInputSchema
>
export type AdminListPostpaidStatementsResult = z.infer<
	typeof AdminListPostpaidStatementsResultSchema
>
export type AdminListEnpPostpaidPeriodsInput = z.infer<
	typeof AdminListEnpPostpaidPeriodsInputSchema
>
export type AdminListEnpPostpaidUsageInput = z.infer<typeof AdminListEnpPostpaidUsageInputSchema>
export type AdminExportEnpPostpaidStatementInput = z.infer<
	typeof AdminExportEnpPostpaidStatementInputSchema
>
export type AdminSetPostpaidCreditLimitInput = z.infer<
	typeof AdminSetPostpaidCreditLimitInputSchema
>
export type AdminSetPostpaidCreditLimitResult = z.infer<
	typeof AdminSetPostpaidCreditLimitResultSchema
>
export type PostpaidDefaultCreditLimit = z.infer<typeof PostpaidDefaultCreditLimitSchema>
export type AdminMarkPostpaidStatementPaidInput = z.infer<
	typeof AdminMarkPostpaidStatementPaidInputSchema
>
export type AdminPostpaidConflict = z.infer<typeof AdminPostpaidConflictSchema>

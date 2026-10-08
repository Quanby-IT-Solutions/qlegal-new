import { z } from "zod"

export const PostpaidStatementStatusEnum = z.enum([
	"pending_issue",
	"issued",
	"overdue",
	"paid",
	"settled",
	"void",
])

export const PostpaidStatementSchema = z.object({
	id: z.string(),
	userId: z.string(),
	workspaceSubOrgId: z.string(),
	periodStart: z.string(),
	periodEnd: z.string(),
	periodLabel: z.string(),
	usageTokens: z.number().int(),
	amountPhp: z.number().int(),
	status: PostpaidStatementStatusEnum,
	billerooInvoiceReference: z.string().nullable(),
	issuedAt: z.string().nullable(),
	dueAt: z.string().nullable(),
	paidAt: z.string().nullable(),
	settledAt: z.string().nullable(),
	createdAt: z.string(),
})

export const PostpaidSummarySchema = z.object({
	/** Module on and the caller is an ENP. */
	enabled: z.boolean(),
	/** Enabled and not suspended: spends can go past the balance. */
	active: z.boolean(),
	suspended: z.boolean(),
	suspendedAt: z.string().nullable(),
	unbilledTokens: z.number().int(),
	unbilledPhp: z.number().int(),
	currentPeriodStart: z.string(),
	currentPeriodEnd: z.string(),
	currentPeriodLabel: z.string(),
	graceDays: z.number().int(),
	openStatement: PostpaidStatementSchema.nullable(),
})

export const ListPostpaidStatementsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(12),
	offset: z.coerce.number().int().min(0).default(0),
})

export const ListPostpaidStatementsResultSchema = z.object({
	items: z.array(PostpaidStatementSchema),
	total: z.number().int(),
})

export const PostpaidUsageItemSchema = z.object({
	id: z.string(),
	createdAt: z.string(),
	entryType: z.string(),
	chargeLabel: z.string(),
	totalTokens: z.number().int(),
	postpaidTokens: z.number().int(),
	coveredByBalanceTokens: z.number().int(),
	postpaidPhp: z.number().int(),
	appointmentId: z.string().nullable(),
	appointmentTitle: z.string().nullable(),
	appointmentScheduledAt: z.string().nullable(),
	clientName: z.string().nullable(),
})

export const PostpaidUsageSubtotalSchema = z.object({
	entryType: z.string(),
	chargeLabel: z.string(),
	count: z.number().int(),
	postpaidTokens: z.number().int(),
	postpaidPhp: z.number().int(),
})

export const ListPostpaidUsageInputSchema = z.object({
	/** Omit for the current unbilled period. */
	statementId: z.string().min(1).optional(),
	/** `createdAt` of the last item from the previous page. */
	cursor: z.string().optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
})

export const ListPostpaidUsageResultSchema = z.object({
	statement: PostpaidStatementSchema.nullable(),
	periodStart: z.string(),
	periodEnd: z.string(),
	periodLabel: z.string(),
	totalTokens: z.number().int(),
	totalPhp: z.number().int(),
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

export const AdminListPostpaidStatementsInputSchema = z.object({
	status: PostpaidStatementStatusEnum.optional(),
	userId: z.string().min(1).optional(),
	/** ENP name or email. */
	search: z.string().max(200).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
	offset: z.coerce.number().int().min(0).default(0),
})

export const AdminPostpaidStatementSchema = PostpaidStatementSchema.extend({
	enpName: z.string(),
	enpEmail: z.string(),
})

export const AdminListPostpaidStatementsResultSchema = z.object({
	items: z.array(AdminPostpaidStatementSchema),
	total: z.number().int(),
})

export const AdminPostpaidStatementActionInputSchema = z.object({
	statementId: z.string().min(1),
	note: z.string().max(500).optional(),
})

export const AdminLiftPostpaidSuspensionInputSchema = z.object({
	userId: z.string().min(1),
	workspaceSubOrgId: z.string().min(1),
})

export const AdminLiftPostpaidSuspensionResultSchema = z.object({
	lifted: z.boolean(),
})

export type PostpaidStatementStatus = z.infer<typeof PostpaidStatementStatusEnum>
export type PostpaidStatement = z.infer<typeof PostpaidStatementSchema>
export type PostpaidSummary = z.infer<typeof PostpaidSummarySchema>
export type ListPostpaidStatementsResult = z.infer<typeof ListPostpaidStatementsResultSchema>
export type PostpaidUsageItem = z.infer<typeof PostpaidUsageItemSchema>
export type PostpaidUsageSubtotal = z.infer<typeof PostpaidUsageSubtotalSchema>
export type ListPostpaidUsageInput = z.infer<typeof ListPostpaidUsageInputSchema>
export type ListPostpaidUsageResult = z.infer<typeof ListPostpaidUsageResultSchema>
export type AdminPostpaidStatement = z.infer<typeof AdminPostpaidStatementSchema>
export type AdminListPostpaidStatementsInput = z.infer<typeof AdminListPostpaidStatementsInputSchema>
export type AdminListPostpaidStatementsResult = z.infer<
	typeof AdminListPostpaidStatementsResultSchema
>

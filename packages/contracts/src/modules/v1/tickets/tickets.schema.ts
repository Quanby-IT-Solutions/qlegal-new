import { z } from "zod"

// ============================================================================
// SCHEMAS
// ============================================================================
export const TicketPrioritySchema = z.enum(["low", "medium", "high", "urgent"])
export const TicketStatusSchema = z.enum(["received", "in_progress", "resolved", "closed"])
export const TicketStatusGroupSchema = z.enum(["active", "history"])
export const TICKET_STATUS_GROUPS = {
	active: ["received", "in_progress"],
	history: ["resolved", "closed"],
} as const satisfies Record<
	z.infer<typeof TicketStatusGroupSchema>,
	ReadonlyArray<z.infer<typeof TicketStatusSchema>>
>
export const TicketCategorySchema = z.enum([
	"auth",
	"appointment",
	"document",
	"payment",
	"kyc",
	"technical",
	"account",
	"messaging",
	"legal",
	"other",
])

export const TicketCategoryMetadata = {
	auth: { code: "AUTH", label: "Authentication" },
	appointment: { code: "APPT", label: "Appointment" },
	document: { code: "DOC", label: "Document" },
	payment: { code: "PAY", label: "Payment" },
	kyc: { code: "KYC", label: "KYC" },
	technical: { code: "TECH", label: "Technical" },
	account: { code: "ACCT", label: "Account" },
	messaging: { code: "MSG", label: "Messaging" },
	legal: { code: "LEGAL", label: "Legal" },
	other: { code: "OTHER", label: "Other" },
} as const satisfies Record<z.infer<typeof TicketCategorySchema>, { code: string; label: string }>

export const TICKET_ANALYTICS_MAX_RANGE_DAYS = 93

function utcDateOffset(days: number): string {
	const date = new Date()
	date.setUTCDate(date.getUTCDate() + days)
	return date.toISOString().slice(0, 10)
}

function isUtcCalendarDate(value: string): boolean {
	const parsed = new Date(`${value}T00:00:00.000Z`)
	return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

const TicketAnalyticsDateSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.refine(isUtcCalendarDate, "Invalid calendar date")

const ticketAnalyticsDateRangeFields = {
	from: TicketAnalyticsDateSchema.optional().default(() => utcDateOffset(-29)),
	to: TicketAnalyticsDateSchema.optional().default(() => utcDateOffset(0)),
}

function validateTicketAnalyticsRange(value: { from: string; to: string }, ctx: z.RefinementCtx) {
	const from = new Date(`${value.from}T00:00:00.000Z`)
	const to = new Date(`${value.to}T00:00:00.000Z`)
	const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1
	if (from > to) {
		ctx.addIssue({ code: "custom", path: ["to"], message: "to must be on or after from" })
	}
	if (days > TICKET_ANALYTICS_MAX_RANGE_DAYS) {
		ctx.addIssue({
			code: "custom",
			path: ["to"],
			message: `Date range cannot exceed ${TICKET_ANALYTICS_MAX_RANGE_DAYS} days`,
		})
	}
}

/** Inclusive UTC calendar dates, bounded to keep live analytics queries predictable. */
export const TicketAnalyticsDateRangeInputSchema = z
	.object(ticketAnalyticsDateRangeFields)
	.superRefine(validateTicketAnalyticsRange)

export const TicketAnalyticsInputSchema = z
	.object({
		...ticketAnalyticsDateRangeFields,
		status: TicketStatusSchema.optional(),
		category: TicketCategorySchema.optional(),
	})
	.superRefine(validateTicketAnalyticsRange)

export const TicketAnalyticsRangeSchema = z.object({
	from: TicketAnalyticsDateSchema,
	to: TicketAnalyticsDateSchema,
})

export const TicketCategoryBreakdownSchema = z.object({
	key: TicketCategorySchema,
	count: z.number().int().nonnegative(),
})

export const TicketStatusBreakdownSchema = z.object({
	key: TicketStatusSchema,
	count: z.number().int().nonnegative(),
})

export const TicketSubmissionTrendPointSchema = z.object({
	date: TicketAnalyticsDateSchema,
	submitted: z.number().int().nonnegative(),
})

export const TicketAnalyticsMineResultSchema = z.object({
	range: TicketAnalyticsRangeSchema,
	totals: z.object({
		submitted: z.number().int().nonnegative(),
		open: z.number().int().nonnegative(),
		inProgress: z.number().int().nonnegative(),
		resolved: z.number().int().nonnegative(),
		closed: z.number().int().nonnegative(),
	}),
	categoryBreakdown: z.array(TicketCategoryBreakdownSchema),
	statusBreakdown: z.array(TicketStatusBreakdownSchema),
	submissionTrend: z.array(TicketSubmissionTrendPointSchema),
})

export const TicketTimelineItemSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("submitted"),
		label: z.string(),
		occurredAt: z.string(),
	}),
	z.object({
		type: z.literal("viewed"),
		label: z.string(),
		occurredAt: z.string(),
		actorUserId: z.string().nullable(),
	}),
	z.object({
		type: z.literal("status"),
		label: z.string(),
		occurredAt: z.string(),
		from: TicketStatusSchema.nullable(),
		to: TicketStatusSchema,
	}),
])

const baseTicketSchema = z.object({
	id: z.number().int().positive(),
	ticketCode: z.string(),
	category: TicketCategorySchema,
	name: z.string().min(1, "Name is required").max(255, "Name too long"),
	email: z.string().max(320).email("Invalid email address"),
	subject: z.string().min(1, "Subject is required").max(255, "Subject too long"),
	priority: TicketPrioritySchema.default("medium"),
	concern: z.string().min(1, "Concern is required").max(5000, "Concern too long"),
	status: TicketStatusSchema.default("received"),
	authorId: z.string().nullable(),
	firstViewedAt: z.string().nullable(),
	firstViewedByUserId: z.string().nullable(),
	isUnread: z.boolean(),
	timeline: z.array(TicketTimelineItemSchema).default([]),
	createdAt: z
		.union([z.date(), z.string()])
		.transform(val => (typeof val === "string" ? new Date(val) : val)),
	updatedAt: z
		.union([z.date(), z.string()])
		.transform(val => (typeof val === "string" ? new Date(val) : val)),
})

export const TicketSchema = baseTicketSchema

export const MyTicketDetailSchema = baseTicketSchema.extend({
	supportConversationId: z.string().nullable(),
	hasSupportMessage: z.boolean(),
	lastSupportMessageAt: z.string().nullable(),
})

export const TicketIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const CreateTicketSchema = TicketSchema.pick({
	name: true,
	email: true,
	subject: true,
	priority: true,
	concern: true,
	category: true,
}).extend({
	category: TicketCategorySchema.optional().default("other"),
})

export const CreateMyTicketSchema = TicketSchema.pick({
	name: true,
	email: true,
	subject: true,
	priority: true,
	concern: true,
	category: true,
})

export const ListMyTicketsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(20),
	offset: z.coerce.number().int().min(0).optional().default(0),
	status: TicketStatusSchema.optional(),
	statusGroup: TicketStatusGroupSchema.optional(),
})

export const ListMyTicketsResultSchema = z.object({
	items: z.array(TicketSchema),
	total: z.number().int().nonnegative(),
})

export type Ticket = z.infer<typeof TicketSchema>
export type MyTicketDetail = z.infer<typeof MyTicketDetailSchema>
export type TicketCategory = z.infer<typeof TicketCategorySchema>
export type TicketStatusGroup = z.infer<typeof TicketStatusGroupSchema>
export type CreateTicketInput = z.infer<typeof CreateTicketSchema>
export type CreateMyTicketInput = z.infer<typeof CreateMyTicketSchema>
export type ListMyTicketsInput = z.infer<typeof ListMyTicketsInputSchema>
export type ListMyTicketsResult = z.infer<typeof ListMyTicketsResultSchema>
export type TicketTimelineItem = z.infer<typeof TicketTimelineItemSchema>
export type TicketAnalyticsInput = z.infer<typeof TicketAnalyticsInputSchema>
export type TicketAnalyticsMineResult = z.infer<typeof TicketAnalyticsMineResultSchema>

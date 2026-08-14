import { z } from "zod"

export const TicketingStatusSchema = z.enum(["pending", "ongoing", "done"])
export const TicketingPrioritySchema = z.enum(["low", "normal", "high"])

const IsoDateTimeSchema = z.string().datetime({ offset: true })
const TicketingUuidSchema = z.string().uuid()

export const TicketingProjectSchema = z.object({
	id: TicketingUuidSchema,
	code: z.string().min(1).max(40),
	title: z.string().min(1).max(120),
})

export const TicketingActorSchema = z.object({
	id: TicketingUuidSchema,
	name: z.string().min(1),
	email: z.string().email(),
})

/**
 * Ticketing's collection response intentionally omits `projectId` and
 * `resolvedAt`; its detail response includes them. Optional display-name
 * fields keep the host contract forward-compatible with enriched API rows.
 */
export const TicketingTicketSchema = z.object({
	id: TicketingUuidSchema,
	ticketNumber: z.number().int().positive(),
	title: z.string().min(1).max(160),
	description: z.string().min(1).max(5000),
	status: TicketingStatusSchema,
	priority: TicketingPrioritySchema,
	category: z.string().min(1).max(80),
	department: z.string().max(80).nullable(),
	location: z.string().max(120).nullable(),
	dueDate: IsoDateTimeSchema.nullable(),
	projectId: TicketingUuidSchema.optional(),
	requesterId: TicketingUuidSchema,
	requesterName: z.string().min(1).nullable().optional(),
	assigneeId: TicketingUuidSchema.nullable(),
	assigneeName: z.string().min(1).nullable().optional(),
	resolvedAt: IsoDateTimeSchema.nullable().optional(),
	createdAt: IsoDateTimeSchema,
	updatedAt: IsoDateTimeSchema,
})

export const TicketingStatusHistorySchema = z.object({
	id: TicketingUuidSchema,
	fromStatus: TicketingStatusSchema.nullable(),
	toStatus: TicketingStatusSchema,
	createdAt: IsoDateTimeSchema,
	changedBy: z.string().min(1).optional(),
	changedById: TicketingUuidSchema.optional(),
})

export const TicketingCommentSchema = z.object({
	id: TicketingUuidSchema,
	ticketId: TicketingUuidSchema.optional(),
	parentCommentId: TicketingUuidSchema.nullable(),
	authorId: TicketingUuidSchema,
	authorName: z.string().min(1).optional(),
	authorEmail: z.string().email().optional(),
	body: z.string().min(1).max(3000),
	createdAt: IsoDateTimeSchema,
	canManage: z.boolean().optional(),
})

export const TicketingAttachmentSchema = z.object({
	id: TicketingUuidSchema,
	filename: z.string().min(1).max(255),
	mimeType: z.string().min(1).max(160),
	size: z.number().int().nonnegative(),
	createdAt: IsoDateTimeSchema,
})

export const ListTicketingTicketsInputSchema = z
	.object({
		limit: z.coerce.number().int().min(1).max(100).default(50),
	})
	.strict()

export const TicketingTicketIdSchema = z
	.object({
		ticketId: TicketingUuidSchema,
	})
	.strict()

const TicketingDueDateInputSchema = z.string().refine(value => {
	if (value === "") return true
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
	if (!match) return false
	const year = Number(match[1])
	const month = Number(match[2])
	const day = Number(match[3])
	const date = new Date(Date.UTC(year, month - 1, day))
	return (
		date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
	)
}, "Use a valid date in YYYY-MM-DD format")

export const CreateTicketingTicketInputSchema = z
	.object({
		title: z.string().trim().min(3).max(160),
		description: z.string().trim().min(1).max(5000),
		priority: TicketingPrioritySchema.default("normal"),
		category: z.string().trim().min(2).max(80),
		department: z.string().trim().max(80).optional().or(z.literal("")),
		location: z.string().trim().max(120).optional().or(z.literal("")),
		dueDate: TicketingDueDateInputSchema.optional(),
	})
	.strict()

const EditableTicketingTicketFieldsSchema = z.object({
	title: CreateTicketingTicketInputSchema.shape.title.optional(),
	description: CreateTicketingTicketInputSchema.shape.description.optional(),
	status: TicketingStatusSchema.optional(),
	priority: TicketingPrioritySchema.optional(),
	category: CreateTicketingTicketInputSchema.shape.category.optional(),
	department: CreateTicketingTicketInputSchema.shape.department,
	location: CreateTicketingTicketInputSchema.shape.location,
	dueDate: TicketingDueDateInputSchema.optional(),
})

export const UpdateTicketingTicketInputSchema = TicketingTicketIdSchema.extend(
	EditableTicketingTicketFieldsSchema.shape
)
	.strict()
	.refine(value => Object.keys(value).some(key => key !== "ticketId"), {
		message: "Send at least one editable ticket field.",
	})

export const TicketingCommentListInputSchema = TicketingTicketIdSchema

export const CreateTicketingCommentInputSchema = TicketingTicketIdSchema.extend({
	body: z.string().trim().min(1).max(3000),
	parentCommentId: TicketingUuidSchema.optional(),
}).strict()

export const TicketingCommentIdSchema = TicketingTicketIdSchema.extend({
	commentId: TicketingUuidSchema,
}).strict()

export const UpdateTicketingCommentInputSchema = TicketingCommentIdSchema.extend({
	body: z.string().trim().min(1).max(3000),
}).strict()

export const TicketingTicketAttachmentsInputSchema = TicketingTicketIdSchema
export const TicketingCommentAttachmentsInputSchema = TicketingCommentIdSchema

export const ListTicketingTicketsResultSchema = z.object({
	project: TicketingProjectSchema,
	tickets: z.array(TicketingTicketSchema),
})

export const GetTicketingTicketResultSchema = z.object({
	ticket: TicketingTicketSchema,
	project: TicketingProjectSchema,
	requester: TicketingActorSchema.nullable().optional(),
	assignee: TicketingActorSchema.nullable().optional(),
	history: z.array(TicketingStatusHistorySchema).optional(),
})

export const CreateTicketingTicketResultSchema = z.object({
	ticket: TicketingTicketSchema,
	project: TicketingProjectSchema,
})

export const UpdateTicketingTicketResultSchema = z.object({
	ticket: TicketingTicketSchema,
})

export const DeleteTicketingResourceResultSchema = z.object({
	success: z.literal(true),
})

export const ListTicketingCommentsResultSchema = z.object({
	comments: z.array(TicketingCommentSchema),
})

export const CreateTicketingCommentResultSchema = z.object({
	comment: TicketingCommentSchema,
})

export const UpdateTicketingCommentResultSchema = CreateTicketingCommentResultSchema

export const ListTicketingAttachmentsResultSchema = z.object({
	attachments: z.array(TicketingAttachmentSchema),
})

export const CreateTicketingAttachmentResultSchema = z.object({
	attachment: TicketingAttachmentSchema,
})

export type TicketingStatus = z.infer<typeof TicketingStatusSchema>
export type TicketingPriority = z.infer<typeof TicketingPrioritySchema>
export type TicketingProject = z.infer<typeof TicketingProjectSchema>
export type TicketingActor = z.infer<typeof TicketingActorSchema>
export type TicketingTicket = z.infer<typeof TicketingTicketSchema>
export type TicketingStatusHistory = z.infer<typeof TicketingStatusHistorySchema>
export type TicketingComment = z.infer<typeof TicketingCommentSchema>
export type TicketingAttachment = z.infer<typeof TicketingAttachmentSchema>
export type CreateTicketingTicketInput = z.infer<typeof CreateTicketingTicketInputSchema>
export type UpdateTicketingTicketInput = z.infer<typeof UpdateTicketingTicketInputSchema>
export type CreateTicketingCommentInput = z.infer<typeof CreateTicketingCommentInputSchema>
export type UpdateTicketingCommentInput = z.infer<typeof UpdateTicketingCommentInputSchema>

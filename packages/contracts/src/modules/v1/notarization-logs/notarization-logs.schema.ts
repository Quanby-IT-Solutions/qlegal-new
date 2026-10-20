import { oc } from "@orpc/contract"
import { z } from "zod"

export const NOTARIZATION_LOG_TIME_ZONE = "Asia/Manila"

export const NotarizationLogActTypeSchema = z.enum([
	"deed_of_sale",
	"affidavit",
	"special_power_of_attorney",
	"general_power_of_attorney",
	"acknowledgment",
	"jurat",
	"oath",
	"certification",
	"protest",
	"deposition",
	"other",
])

export const NotarizationLogCompletionStatusSchema = z.enum(["completed", "incomplete", "void"])

export const NotarizationLogScStatusSchema = z.enum([
	"draft",
	"pending_upload",
	"uploaded",
	"pending_review",
	"approved",
	"rejected",
	"synced",
	"sync_failed",
])

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const NotarizationLogsQuerySchema = z.object({
	/** Inclusive Manila calendar date. Defaults to today. */
	from: IsoDateSchema.optional(),
	/** Inclusive Manila calendar date. Defaults to today. */
	to: IsoDateSchema.optional(),
	q: z
		.string()
		.trim()
		.max(200)
		.optional()
		.transform(value => (value ? value : undefined)),
	enpUserId: z.string().min(1).max(128).optional(),
	actType: NotarizationLogActTypeSchema.optional(),
	completionStatus: NotarizationLogCompletionStatusSchema.optional(),
	scStatus: NotarizationLogScStatusSchema.optional(),
	limit: z.coerce.number().int().min(1).max(2000).default(25),
	offset: z.coerce.number().int().min(0).default(0),
})

export const NotarizationLogRowSchema = z.object({
	id: z.string(),
	executedAt: z.string(),
	actNumber: z.string(),
	entryNumber: z.string().nullable(),
	title: z.string(),
	actType: NotarizationLogActTypeSchema,
	enpUserId: z.string(),
	enpName: z.string(),
	enpEmail: z.string(),
	parties: z.string(),
	bookNo: z.string().nullable(),
	pageNo: z.string().nullable(),
	feePhp: z.number().int().nullable(),
	completionStatus: NotarizationLogCompletionStatusSchema,
	scStatus: NotarizationLogScStatusSchema,
	appointmentId: z.string().nullable(),
})

export const NotarizationLogsSummarySchema = z.object({
	total: z.number().int().nonnegative(),
	completed: z.number().int().nonnegative(),
	incomplete: z.number().int().nonnegative(),
	voided: z.number().int().nonnegative(),
	uniqueEnps: z.number().int().nonnegative(),
	feePhp: z.number().int().nonnegative(),
	/** Completed count for the immediately previous period of the same length. */
	previousCompleted: z.number().int().nonnegative(),
})

export const NotarizationLogsHourSchema = z.object({
	hour: z.number().int().min(0).max(23),
	count: z.number().int().nonnegative(),
})

export const NotarizationLogsActTypeCountSchema = z.object({
	actType: NotarizationLogActTypeSchema,
	count: z.number().int().nonnegative(),
})

export const NotarizationLogsEnpCountSchema = z.object({
	enpUserId: z.string(),
	enpName: z.string(),
	count: z.number().int().nonnegative(),
	completed: z.number().int().nonnegative(),
	feePhp: z.number().int().nonnegative(),
})

export const NotarizationLogsResultSchema = z.object({
	timeZone: z.literal(NOTARIZATION_LOG_TIME_ZONE),
	from: IsoDateSchema,
	to: IsoDateSchema,
	generatedAt: z.string(),
	summary: NotarizationLogsSummarySchema,
	/** Filled for a single calendar day so the page can show hourly volume. */
	byHour: z.array(NotarizationLogsHourSchema),
	byActType: z.array(NotarizationLogsActTypeCountSchema),
	byEnp: z.array(NotarizationLogsEnpCountSchema),
	total: z.number().int().nonnegative(),
	limit: z.number().int().positive(),
	offset: z.number().int().nonnegative(),
	rows: z.array(NotarizationLogRowSchema),
})

export type NotarizationLogsQuery = z.infer<typeof NotarizationLogsQuerySchema>
export type NotarizationLogRow = z.infer<typeof NotarizationLogRowSchema>
export type NotarizationLogsResult = z.infer<typeof NotarizationLogsResultSchema>

export const notarizationLogsContract = {
	list: oc
		.route({
			method: "GET",
			path: "/notarization-logs",
			summary: "Super admin notarization log for a Manila calendar range",
			tags: ["Notarization Logs"],
		})
		.input(NotarizationLogsQuerySchema)
		.output(NotarizationLogsResultSchema),
}

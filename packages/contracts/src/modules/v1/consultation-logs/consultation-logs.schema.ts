import { oc } from "@orpc/contract"
import { z } from "zod"

export const CONSULTATION_LOG_TIME_ZONE = "Asia/Manila"

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const ConsultationLogStageSchema = z.enum([
	"awaiting_lawyer",
	"under_review",
	"quote_sent",
	"approved",
	"in_session",
	"completed",
	"cancelled",
])

export const ConsultationLogDrrStatusSchema = z.enum([
	"open",
	"pending",
	"quote_sent",
	"awaiting_enp_approval",
	"approved",
	"rejected",
	"declined",
	"cancelled",
])

export const ConsultationLogAppointmentStatusSchema = z.enum([
	"pending",
	"quote_sent",
	"confirmed",
	"in_session",
	"ended",
	"declined",
	"cancelled",
])

export const ConsultationLogsQuerySchema = z.object({
	from: IsoDateSchema.optional(),
	to: IsoDateSchema.optional(),
	q: z
		.string()
		.trim()
		.max(200)
		.optional()
		.transform(value => (value ? value : undefined)),
	stage: ConsultationLogStageSchema.optional(),
	enpUserId: z.string().min(1).max(128).optional(),
	limit: z.coerce.number().int().min(1).max(200).default(25),
	offset: z.coerce.number().int().min(0).default(0),
})

export const ConsultationLogRowSchema = z.object({
	id: z.string(),
	title: z.string(),
	stage: ConsultationLogStageSchema,
	sessionMode: z.enum(["remote", "in_person", "hybrid"]),
	clientName: z.string(),
	clientEmail: z.string(),
	enpName: z.string().nullable(),
	enpEmail: z.string().nullable(),
	scheduledAt: z.string().nullable(),
	createdAt: z.string(),
	/**
	 * Current progress milestone and when it happened (not raw DB updatedAt).
	 */
	latestEventLabel: z.string(),
	latestEventAt: z.string(),

	drrStatus: ConsultationLogDrrStatusSchema,
	appointmentStatus: ConsultationLogAppointmentStatusSchema.nullable(),
	appointmentId: z.string().nullable(),

	cancelledBy: z.enum(["client", "enp"]).nullable(),
	cancelReason: z.string().nullable(),

	quoteSentAt: z.string().nullable(),
	respondedAt: z.string().nullable(),
	confirmedAt: z.string().nullable(),
	paymentChannel: z.string().nullable(),
	feePhp: z.number().int().nullable(),
	durationMinutes: z.number().int().nullable(),
})

export const ConsultationLogStageCountsSchema = z.object({
	awaiting_lawyer: z.number().int().nonnegative(),
	under_review: z.number().int().nonnegative(),
	quote_sent: z.number().int().nonnegative(),
	approved: z.number().int().nonnegative(),
	in_session: z.number().int().nonnegative(),
	completed: z.number().int().nonnegative(),
	cancelled: z.number().int().nonnegative(),
})

export const ConsultationLogsSummarySchema = z.object({
	total: z.number().int().nonnegative(),
	completed: z.number().int().nonnegative(),
	inSession: z.number().int().nonnegative(),
	cancelled: z.number().int().nonnegative(),
	uniqueLawyers: z.number().int().nonnegative(),
	totalFeePhp: z.number().int().nonnegative(),
	previousCompleted: z.number().int().nonnegative(),
})

export const ConsultationLogsEnpCountSchema = z.object({
	enpUserId: z.string(),
	enpName: z.string(),
	count: z.number().int().nonnegative(),
	completed: z.number().int().nonnegative(),
	feePhp: z.number().int().nonnegative(),
})

export const ConsultationLogsResultSchema = z.object({
	timeZone: z.literal(CONSULTATION_LOG_TIME_ZONE),
	from: IsoDateSchema,
	to: IsoDateSchema,
	generatedAt: z.string(),
	summary: ConsultationLogsSummarySchema,
	stageCounts: ConsultationLogStageCountsSchema,
	byEnp: z.array(ConsultationLogsEnpCountSchema),
	total: z.number().int().nonnegative(),
	limit: z.number().int().positive(),
	offset: z.number().int().nonnegative(),
	rows: z.array(ConsultationLogRowSchema),
})

export type ConsultationLogStage = z.infer<typeof ConsultationLogStageSchema>
export type ConsultationLogsQuery = z.infer<typeof ConsultationLogsQuerySchema>
export type ConsultationLogRow = z.infer<typeof ConsultationLogRowSchema>
export type ConsultationLogsResult = z.infer<typeof ConsultationLogsResultSchema>

export const consultationLogsContract = {
	list: oc
		.route({
			method: "GET",
			path: "/consultation-logs",
			summary: "Super admin consultation log for a Manila calendar range",
			tags: ["Consultation Logs"],
		})
		.input(ConsultationLogsQuerySchema)
		.output(ConsultationLogsResultSchema),
}

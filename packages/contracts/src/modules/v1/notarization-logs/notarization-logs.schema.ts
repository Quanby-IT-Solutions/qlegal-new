import { oc } from "@orpc/contract"
import { z } from "zod"

import { SessionQreditChargedSchema } from "../tokens/tokens.schema.js"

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
	/**
	 * How many registry acts share this row's appointment (meeting). 1 when alone or
	 * unlinked; >1 means several documents were stamped in the same session.
	 */
	meetingDocumentCount: z.number().int().positive().default(1),
	/** ENP session Qredits charged for the linked appointment; null when uncharged. */
	qreditsConsumed: SessionQreditChargedSchema.nullable(),
	/** When the upload was approved to proceed, or the ENP's claim when that is the only record. */
	approvedAt: z.string().nullable(),
	/** When the act was synced to the Supreme Court. */
	syncedAt: z.string().nullable(),
	/** Seconds from approval to a completed act. Null until both timestamps exist. */
	approvalToCompletedSeconds: z.number().int().nonnegative().nullable(),
	/** Seconds from a completed act to Supreme Court sync. Null until both timestamps exist. */
	completedToSyncedSeconds: z.number().int().nonnegative().nullable(),
})

export const NotarizationLogsSummarySchema = z.object({
	total: z.number().int().nonnegative(),
	completed: z.number().int().nonnegative(),
	incomplete: z.number().int().nonnegative(),
	voided: z.number().int().nonnegative(),
	uniqueEnps: z.number().int().nonnegative(),
	feePhp: z.number().int().nonnegative(),
	/** Unique by appointmentId across acts in the filtered range. */
	qreditsConsumed: z.number().int().nonnegative(),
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
	/** Unique by appointmentId for this ENP in the filtered range. */
	qreditsConsumed: z.number().int().nonnegative(),
})

export const NotarizationLogsEnpOptionSchema = z.object({
	enpUserId: z.string(),
	enpName: z.string(),
})

export const NotarizationLogsResultSchema = z.object({
	timeZone: z.literal(NOTARIZATION_LOG_TIME_ZONE),
	from: IsoDateSchema,
	to: IsoDateSchema,
	generatedAt: z.string(),
	summary: NotarizationLogsSummarySchema,
	/** Notaries with entries in this range, ignoring the selected-notary filter. */
	enpOptions: z.array(NotarizationLogsEnpOptionSchema),
	/** Filled for a single calendar day so the page can show hourly volume. */
	byHour: z.array(NotarizationLogsHourSchema),
	byActType: z.array(NotarizationLogsActTypeCountSchema),
	byEnp: z.array(NotarizationLogsEnpCountSchema),
	total: z.number().int().nonnegative(),
	limit: z.number().int().positive(),
	offset: z.number().int().nonnegative(),
	rows: z.array(NotarizationLogRowSchema),
})

/**
 * Where an uploaded document is on its way to a notarial book entry. Derived from the upload
 * status, then (once approved) from its appointment and QuickSign project.
 */
export const NotarizationUploadStageSchema = z.enum([
	"awaiting_notary",
	"under_review",
	"quote_sent",
	"approved",
	"in_session",
	"notarized",
	"cancelled",
])

export const NotarizationUploadsQuerySchema = z.object({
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
	stage: NotarizationUploadStageSchema.optional(),
	limit: z.coerce.number().int().min(1).max(200).default(25),
	offset: z.coerce.number().int().min(0).default(0),
})

export const NotarizationUploadDrrStatusSchema = z.enum([
	"open",
	"pending",
	"quote_sent",
	"awaiting_enp_approval",
	"approved",
	"rejected",
	"declined",
	"cancelled",
])

export const NotarizationUploadAppointmentStatusSchema = z.enum([
	"pending",
	"quote_sent",
	"confirmed",
	"in_session",
	"ended",
	"declined",
	"cancelled",
])

export const NotarizationUploadSigningStatusSchema = z.enum(["not_started", "active", "completed"])

export const NotarizationUploadQuicksignStatusSchema = z.enum([
	"draft",
	"pending_signatures",
	"partially_signed",
	"completed",
	"expired",
	"cancelled",
])

export const NotarizationUploadRowSchema = z.object({
	id: z.string(),
	title: z.string(),
	stage: NotarizationUploadStageSchema,
	appointmentPurpose: z.enum(["notarization", "consultation"]),
	sessionMode: z.enum(["remote", "in_person", "hybrid"]),
	clientName: z.string(),
	clientEmail: z.string(),
	enpName: z.string().nullable(),
	/** Appointment or quoted time, when one is set. */
	scheduledAt: z.string().nullable(),
	createdAt: z.string(),
	/**
	 * Current progress milestone (Uploaded / Quote sent / Approved / …) and when that
	 * milestone happened. Not a raw DB `updatedAt` — that was confusing admins.
	 */
	latestEventLabel: z.string(),
	latestEventAt: z.string(),

	/** Raw document review request status. */
	drrStatus: NotarizationUploadDrrStatusSchema,
	/** Raw appointment status, null when no appointment exists yet. */
	appointmentStatus: NotarizationUploadAppointmentStatusSchema.nullable(),
	/** ENB e-signing phase status on the appointment. */
	signingStatus: NotarizationUploadSigningStatusSchema.nullable(),
	/** QuickSign (IEN) project status, null when path is meeting or no project exists. */
	quicksignStatus: NotarizationUploadQuicksignStatusSchema.nullable(),
	/** `meeting` = REN video session; `quicksign` = IEN in-person e-sign. */
	approvedPath: z.enum(["meeting", "quicksign"]).nullable(),
	/** Appointment ID for cross-referencing with the notarial book. */
	appointmentId: z.string().nullable(),

	/** Who cancelled the appointment (client or enp), null if not cancelled. */
	cancelledBy: z.enum(["client", "enp"]).nullable(),
	/** Human-readable cancellation or decline reason. */
	cancelReason: z.string().nullable(),

	/** When the ENP sent a quote to the client. */
	quoteSentAt: z.string().nullable(),
	/** When the client responded to the quote (approved/rejected/declined). */
	respondedAt: z.string().nullable(),
	/** Payment channel used for the quote fees. */
	paymentChannel: z.string().nullable(),
})

export const NotarizationUploadStageCountsSchema = z.object({
	awaiting_notary: z.number().int().nonnegative(),
	under_review: z.number().int().nonnegative(),
	quote_sent: z.number().int().nonnegative(),
	approved: z.number().int().nonnegative(),
	in_session: z.number().int().nonnegative(),
	notarized: z.number().int().nonnegative(),
	cancelled: z.number().int().nonnegative(),
})

export const NotarizationUploadsResultSchema = z.object({
	timeZone: z.literal(NOTARIZATION_LOG_TIME_ZONE),
	from: IsoDateSchema,
	to: IsoDateSchema,
	generatedAt: z.string(),
	/** Uploads with activity in the range, per stage (ignores the `stage` filter). */
	stageCounts: NotarizationUploadStageCountsSchema,
	total: z.number().int().nonnegative(),
	limit: z.number().int().positive(),
	offset: z.number().int().nonnegative(),
	rows: z.array(NotarizationUploadRowSchema),
})

export type NotarizationLogsQuery = z.infer<typeof NotarizationLogsQuerySchema>
export type NotarizationLogRow = z.infer<typeof NotarizationLogRowSchema>
export type NotarizationLogsResult = z.infer<typeof NotarizationLogsResultSchema>
export type NotarizationUploadStage = z.infer<typeof NotarizationUploadStageSchema>
export type NotarizationUploadsQuery = z.infer<typeof NotarizationUploadsQuerySchema>
export type NotarizationUploadRow = z.infer<typeof NotarizationUploadRowSchema>
export type NotarizationUploadsResult = z.infer<typeof NotarizationUploadsResultSchema>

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
	uploads: oc
		.route({
			method: "GET",
			path: "/notarization-logs/uploads",
			summary: "Super admin view of uploaded documents and their progress toward notarization",
			tags: ["Notarization Logs"],
		})
		.input(NotarizationUploadsQuerySchema)
		.output(NotarizationUploadsResultSchema),
}

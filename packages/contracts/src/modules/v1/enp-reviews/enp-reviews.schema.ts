import { z } from "zod"

export const ENP_REVIEW_COMMENT_MAX_LENGTH = 1000

export const EnpReviewPurposeSchema = z.enum(["notarization", "consultation"])
export const EnpReviewSessionModeSchema = z.enum(["remote", "in_person", "hybrid"])

export const SubmitEnpReviewInputSchema = z.object({
	appointmentId: z.string().min(1),
	rating: z.coerce.number().int().min(1).max(5),
	comment: z.string().trim().max(ENP_REVIEW_COMMENT_MAX_LENGTH).optional(),
})

/** The submitting client's own review (full detail, no masking needed). */
export const MyEnpReviewSchema = z.object({
	id: z.string(),
	appointmentId: z.string(),
	enpUserId: z.string(),
	rating: z.number().int().min(1).max(5),
	comment: z.string().nullable(),
	appointmentPurpose: EnpReviewPurposeSchema,
	sessionMode: EnpReviewSessionModeSchema,
	createdAt: z.string(),
})

export const GetMyEnpReviewInputSchema = z.object({
	appointmentId: z.string().min(1),
})

export const GetMyEnpReviewResultSchema = MyEnpReviewSchema.nullable()

export const PendingEnpReviewSchema = z.object({
	appointmentId: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	title: z.string(),
	appointmentPurpose: EnpReviewPurposeSchema,
	sessionMode: EnpReviewSessionModeSchema,
	scheduledAt: z.string(),
	endedAt: z.string(),
})

export const ListMyPendingEnpReviewsResultSchema = z.object({
	items: z.array(PendingEnpReviewSchema),
	/** Appointment ids the caller already rated (lets list views show “Rated N★” without N requests). */
	rated: z.array(
		z.object({
			appointmentId: z.string(),
			rating: z.number().int().min(1).max(5),
		})
	),
})

export const ListEnpReviewsInputSchema = z.object({
	enpUserId: z.string().min(1),
	limit: z.coerce.number().int().min(1).max(50).optional().default(10),
	offset: z.coerce.number().int().min(0).optional().default(0),
})

export const EnpReviewSummarySchema = z.object({
	average: z.number(),
	count: z.number().int().nonnegative(),
	/** Counts for 5★ down to 1★ (index 0 = 5 stars). */
	distribution: z.array(z.number().int().nonnegative()).length(5),
})

export const PublicEnpReviewSchema = z.object({
	id: z.string(),
	/** Masked, e.g. “Clarence V.” */
	reviewerDisplayName: z.string(),
	reviewerInitials: z.string(),
	rating: z.number().int().min(1).max(5),
	comment: z.string().nullable(),
	appointmentPurpose: EnpReviewPurposeSchema,
	sessionMode: EnpReviewSessionModeSchema,
	createdAt: z.string(),
})

export const ListEnpReviewsResultSchema = z.object({
	summary: EnpReviewSummarySchema,
	items: z.array(PublicEnpReviewSchema),
})

export type EnpReviewPurpose = z.infer<typeof EnpReviewPurposeSchema>
export type EnpReviewSessionMode = z.infer<typeof EnpReviewSessionModeSchema>
export type SubmitEnpReviewInput = z.infer<typeof SubmitEnpReviewInputSchema>
export type MyEnpReview = z.infer<typeof MyEnpReviewSchema>
export type PendingEnpReview = z.infer<typeof PendingEnpReviewSchema>
export type ListMyPendingEnpReviewsResult = z.infer<typeof ListMyPendingEnpReviewsResultSchema>
export type ListEnpReviewsInput = z.infer<typeof ListEnpReviewsInputSchema>
export type EnpReviewSummary = z.infer<typeof EnpReviewSummarySchema>
export type PublicEnpReview = z.infer<typeof PublicEnpReviewSchema>
export type ListEnpReviewsResult = z.infer<typeof ListEnpReviewsResultSchema>

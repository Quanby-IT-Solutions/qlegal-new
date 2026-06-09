import { z } from "zod"

import { TimestampFields } from "../shared/schemas.js"

export const EnpCommissionApplicationStatusEnum = z.enum([
	"submitted",
	"under_review",
	"approved",
	"rejected",
])

export const EnpCommissionApplicationRequirementEnum = z.enum([
	"good_moral",
	"passport_photo",
	"filing_fee",
	"enf_video_certification",
])

export const EnpCommissionApplicationDocumentSchema = z.object({
	requirementKey: EnpCommissionApplicationRequirementEnum,
	fileObjectId: z.string(),
	mimeType: z.string(),
	sizeBytes: z.number().int().nonnegative(),
})

export const EnpCommissionApplicationSchema = z.object({
	id: z.string(),
	applicantUserId: z.string(),
	applicantName: z.string(),
	applicantEmail: z.string(),
	subOrgId: z.string(),
	subOrgName: z.string().nullable(),
	citizenship: z.string(),
	ulasComplianceNumber: z.string().nullable(),
	qualificationsStatement: z.string(),
	undertakingRules: z.boolean(),
	undertakingDataSharing: z.boolean(),
	status: EnpCommissionApplicationStatusEnum,
	submittedAt: z.string(),
	documents: z.array(EnpCommissionApplicationDocumentSchema),
	...TimestampFields,
})

export const SubmitEnpCommissionApplicationSchema = z.object({
	citizenship: z.string().min(1).max(120),
	ulasComplianceNumber: z.string().max(120).optional(),
	qualificationsStatement: z.string().min(1).max(20_000),
	undertakingRules: z.literal(true),
	undertakingDataSharing: z.literal(true),
	documents: z.object({
		good_moral: z.string().min(1),
		passport_photo: z.string().min(1),
		filing_fee: z.string().min(1),
		enf_video_certification: z.string().min(1),
	}),
})

export const EnpCommissionApplicationIdSchema = z.object({
	id: z.coerce.string(),
})

export type EnpCommissionApplication = z.infer<typeof EnpCommissionApplicationSchema>
export type EnpCommissionApplicationDocument = z.infer<typeof EnpCommissionApplicationDocumentSchema>
export type SubmitEnpCommissionApplication = z.infer<typeof SubmitEnpCommissionApplicationSchema>

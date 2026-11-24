import { z } from "zod"

export const NotarioRemoteStatusSchema = z.enum([
	"action_required",
	"in_progress",
	"notarized",
	"rejected",
	"cancelled",
	"expired",
])
export const NotarioReceiptSchema = z
	.object({
		schemaVersion: z.literal(1),
		id: z.string().uuid(),
		dmsDocumentId: z.string().min(1).max(200),
		dmsSubmissionId: z.string().uuid(),
		dmsVersionId: z.string().min(1).max(200),
		externalOrganizationId: z.string().min(1).max(200),
		externalUserId: z.string().min(1).max(200),
		connectionId: z.string().min(1).max(200),
		nphUserId: z.string().min(1).max(200),
		checksumSha256: z.string().regex(/^[a-f0-9]{64}$/),
		status: NotarioRemoteStatusSchema,
		sequence: z.number().int().positive().max(2147483647),
		acceptedAt: z.string().datetime(),
		expiresAt: z.string().datetime(),
		actionUrl: z.string().url().nullable(),
	})
	.strict()
export const NotarioStatusEventSchema = NotarioReceiptSchema.omit({ actionUrl: true })
	.extend({
		eventId: z.string().uuid(),
		occurredAt: z.string().datetime(),
	})
	.strict()
export const NotarioDetailsSchema = z
	.object({
		schemaVersion: z.literal(1),
		latestSubmissionId: z.string().uuid(),
		status: z.enum([
			"queued",
			"uploading",
			"sent",
			"failed",
			"action_required",
			"in_progress",
			"notarized",
			"rejected",
			"cancelled",
			"expired",
		]),
		nphDocumentId: z.string().nullable(),
		sourceVersionId: z.string(),
		nphUserId: z.string(),
		lastSyncedAt: z.string().datetime().nullable(),
	})
	.strict()
export type NotarioReceipt = z.infer<typeof NotarioReceiptSchema>
export type NotarioStatusEvent = z.infer<typeof NotarioStatusEventSchema>
export type NotarioDetails = z.infer<typeof NotarioDetailsSchema>

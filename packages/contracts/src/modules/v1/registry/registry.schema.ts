import { z } from "zod"

import { ActTypeEnum, ScStatusEnum } from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"

export const RegistryActSchema = z.object({
	id: z.string(),
	enpId: z.string(),
	actNumber: z.string(),
	actType: ActTypeEnum,
	title: z.string(),
	parties: z.array(z.object({ name: z.string(), role: z.string() })),
	executedAt: z.string(),
	documentUrl: z.string().nullable(),
	scStatus: ScStatusEnum,
	scSubmittedAt: z.string().nullable(),
	scSyncedAt: z.string().nullable(),
	scRejectionReason: z.string().nullable(),
	...TimestampFields,
})

export const CreateRegistryActSchema = z.object({
	actType: ActTypeEnum,
	title: z.string().min(1),
	parties: z.array(z.object({ name: z.string(), role: z.string() })),
	executedAt: z.string(),
	documentUrl: z.string().url().optional(),
})

export const RegistryActIdSchema = z.object({
	id: z.coerce.string(),
})

export const BulkScSyncInputSchema = z.object({
	actIds: z.array(z.string()).min(1),
})

export const BulkScSyncResultSchema = z.object({
	submitted: z.number(),
	failed: z.number(),
	results: z.array(
		z.object({
			actId: z.string(),
			success: z.boolean(),
			error: z.string().nullable(),
		})
	),
})

export type RegistryAct = z.infer<typeof RegistryActSchema>
export type CreateRegistryAct = z.infer<typeof CreateRegistryActSchema>
export type BulkScSyncResult = z.infer<typeof BulkScSyncResultSchema>

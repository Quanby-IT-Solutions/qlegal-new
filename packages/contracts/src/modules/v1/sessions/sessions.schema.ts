import { z } from "zod"

import { SessionStatusEnum } from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"

export const NotarialSessionSchema = z.object({
	id: z.string(),
	appointmentId: z.string(),
	enpId: z.string(),
	clientId: z.string(),
	clientName: z.string(),
	status: SessionStatusEnum,
	startedAt: z.string().nullable(),
	endedAt: z.string().nullable(),
	recordingUrl: z.string().nullable(),
	documentIds: z.array(z.string()),
	notes: z.string().nullable(),
	...TimestampFields,
})

export const SessionIdSchema = z.object({
	id: z.coerce.string(),
})

export const UpdateSessionStatusSchema = z.object({
	id: z.coerce.string(),
	status: SessionStatusEnum,
	notes: z.string().optional(),
})

export type NotarialSession = z.infer<typeof NotarialSessionSchema>

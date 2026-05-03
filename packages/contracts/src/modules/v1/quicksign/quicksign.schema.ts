import { z } from "zod"

import { QuicksignStatusEnum } from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"

export const QuicksignProjectSchema = z.object({
	id: z.string(),
	title: z.string(),
	description: z.string().nullable(),
	ownerId: z.string(),
	ownerName: z.string(),
	status: QuicksignStatusEnum,
	documentUrl: z.string(),
	signatories: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			email: z.string().email(),
			signedAt: z.string().nullable(),
			order: z.number().int(),
		})
	),
	expiresAt: z.string().nullable(),
	completedAt: z.string().nullable(),
	...TimestampFields,
})

export const CreateQuicksignProjectSchema = z.object({
	title: z.string().min(1).max(255),
	description: z.string().optional(),
	documentUrl: z.string().url(),
	signatories: z.array(
		z.object({
			name: z.string(),
			email: z.string().email(),
			order: z.number().int().default(0),
		})
	),
})

export const QuicksignIdSchema = z.object({
	id: z.coerce.string(),
})

export type QuicksignProject = z.infer<typeof QuicksignProjectSchema>
export type CreateQuicksignProject = z.infer<typeof CreateQuicksignProjectSchema>

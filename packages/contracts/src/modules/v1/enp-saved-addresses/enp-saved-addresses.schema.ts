import { z } from "zod"

export const MEETING_ADDRESS_MIN_LENGTH = 5
export const MEETING_ADDRESS_MAX_LENGTH = 500

export const MeetingAddressSchema = z
	.string()
	.trim()
	.min(MEETING_ADDRESS_MIN_LENGTH, "Enter the full meeting address")
	.max(MEETING_ADDRESS_MAX_LENGTH)

export const EnpSavedAddressSchema = z.object({
	id: z.string(),
	address: z.string(),
	lastUsedAt: z.coerce.date(),
	createdAt: z.coerce.date(),
})

export const EnpSavedAddressIdSchema = z.object({
	id: z.coerce.string(),
})

export const DeleteEnpSavedAddressResponseSchema = z.object({ ok: z.literal(true), id: z.string() })

export type EnpSavedAddress = z.infer<typeof EnpSavedAddressSchema>

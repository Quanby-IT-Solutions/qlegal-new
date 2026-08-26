import { z } from "zod"

export const TlpeSavedCardStatusEnum = z.enum(["pending", "active", "failed", "deleted"])

export const TlpeSavedCardSchema = z.object({
	id: z.string(),
	maskedPan: z.string().nullable(),
	brandLabel: z.string().nullable(),
	status: TlpeSavedCardStatusEnum,
	isDefault: z.boolean(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const ListTlpeSavedCardsResultSchema = z.object({
	cards: z.array(TlpeSavedCardSchema),
})

export const StartTlpeCardRegistrationResultSchema = z.object({
	savedCardId: z.string(),
	redirectUrl: z.string().url(),
	status: z.literal("pending"),
})

export const TlpeSavedCardIdSchema = z.object({
	id: z.string().min(1),
})

export const DeleteTlpeSavedCardResultSchema = z.object({
	id: z.string(),
	deleted: z.literal(true),
})

export const SetDefaultTlpeSavedCardResultSchema = TlpeSavedCardSchema

export type TlpeSavedCard = z.infer<typeof TlpeSavedCardSchema>
export type ListTlpeSavedCardsResult = z.infer<typeof ListTlpeSavedCardsResultSchema>
export type StartTlpeCardRegistrationResult = z.infer<typeof StartTlpeCardRegistrationResultSchema>
export type DeleteTlpeSavedCardResult = z.infer<typeof DeleteTlpeSavedCardResultSchema>

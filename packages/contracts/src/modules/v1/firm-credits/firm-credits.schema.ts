import { z } from "zod"

export const FirmWalletSchema = z.object({
	subOrgId: z.string().min(1),
	availableCredits: z.number().int(),
	creditsPerAppointment: z.number().int().positive(),
	coversClientPlatformFee: z.boolean(),
	updatedAt: z.string().optional(),
})

export const FirmWalletLedgerEntrySchema = z.object({
	id: z.string(),
	subOrgId: z.string(),
	amountCredits: z.number().int(),
	balanceAfterCredits: z.number().int(),
	entryType: z.enum(["top_up", "appointment_debit", "adjustment"]),
	appointmentId: z.string().nullable(),
	actorUserId: z.string().nullable(),
	createdAt: z.string(),
})

export const FirmCreditsSubOrgParamSchema = z.object({
	subOrgId: z.string().min(1),
})

export const FirmCreditsEnsureSchema = z.object({
	subOrgId: z.string().min(1),
})

export const FirmCreditsTopUpSchema = z.object({
	subOrgId: z.string().min(1),
	credits: z.number().int().positive(),
	note: z.string().max(500).optional(),
})

export const FirmCreditsListLedgerInputSchema = z.object({
	subOrgId: z.string().min(1),
	limit: z.coerce.number().int().positive().max(200).optional(),
})

export const FirmCreditsListMyLedgerInputSchema = z.object({
	limit: z.coerce.number().int().positive().max(200).optional(),
})

export const FirmCreditsListLedgerResultSchema = z.object({
	items: z.array(FirmWalletLedgerEntrySchema),
})

export const FirmCreditsMineSchema = z.object({
	subOrgId: z.string().nullable(),
	subOrgName: z.string().nullable(),
	wallet: FirmWalletSchema.nullable(),
	/** Whole appointments remaining at current creditsPerAppointment. */
	appointmentsRemaining: z.number().int().nonnegative(),
	lowBalance: z.boolean(),
})

export const FirmCreditsRequestTopUpSchema = z.object({
	credits: z.number().int().positive(),
	note: z.string().max(500).optional(),
})

export const FirmCreditsRequestTopUpResultSchema = z.object({
	ok: z.literal(true),
	subOrgId: z.string(),
	requestedCredits: z.number().int().positive(),
})

export type FirmWallet = z.infer<typeof FirmWalletSchema>
export type FirmWalletLedgerEntry = z.infer<typeof FirmWalletLedgerEntrySchema>
export type FirmCreditsMine = z.infer<typeof FirmCreditsMineSchema>

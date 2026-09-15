import { z } from "zod"

const dateLikeSchema = z
	.union([z.date(), z.string()])
	.transform(val => (typeof val === "string" ? new Date(val) : val))

export const OnboardingPartnerPublicSchema = z.object({
	id: z.string().min(1),
	slug: z.string().min(1),
	displayName: z.string().min(1),
})

export const OnboardingPartnerSchema = OnboardingPartnerPublicSchema.extend({
	joinToken: z.string().min(1),
	joinUrl: z.string().min(1),
	isActive: z.boolean(),
	sortOrder: z.number().int(),
	createdAt: dateLikeSchema,
	updatedAt: dateLikeSchema,
})

export const OnboardingPartnerResolveSchema = OnboardingPartnerPublicSchema.extend({
	joinUrl: z.string().min(1),
	locked: z.boolean().default(true),
})

export const OnboardingPartnerTokenSchema = z.object({
	token: z.string().min(1).max(128),
})

export const OnboardingPartnerListResultSchema = z.object({
	items: z.array(OnboardingPartnerPublicSchema),
})

export const OnboardingPartnerVolumeRowSchema = z.object({
	id: z.string().min(1),
	slug: z.string().min(1),
	displayName: z.string().min(1),
	isActive: z.boolean(),
	enpSignupCount: z.number().int().nonnegative(),
	partnerApplicationCount: z.number().int().nonnegative(),
})

export const OnboardingPartnerVolumeResultSchema = z.object({
	items: z.array(OnboardingPartnerVolumeRowSchema),
})

export const CreateOnboardingPartnerSchema = z.object({
	slug: z
		.string()
		.min(1)
		.max(64)
		.regex(/^[a-z0-9][a-z0-9._-]*$/i, "Use letters, numbers, dots, hyphens, or underscores"),
	displayName: z.string().min(1).max(120),
	sortOrder: z.number().int().optional(),
	isActive: z.boolean().optional(),
})

export const UpdateOnboardingPartnerSchema = z.object({
	id: z.string().min(1),
	displayName: z.string().min(1).max(120).optional(),
	sortOrder: z.number().int().optional(),
	isActive: z.boolean().optional(),
})

export const OnboardingPartnerIdSchema = z.object({
	id: z.string().min(1),
})

export type OnboardingPartnerPublic = z.infer<typeof OnboardingPartnerPublicSchema>
export type OnboardingPartner = z.infer<typeof OnboardingPartnerSchema>
export type OnboardingPartnerResolve = z.infer<typeof OnboardingPartnerResolveSchema>
export type CreateOnboardingPartner = z.infer<typeof CreateOnboardingPartnerSchema>
export type UpdateOnboardingPartner = z.infer<typeof UpdateOnboardingPartnerSchema>
export type OnboardingPartnerVolumeRow = z.infer<typeof OnboardingPartnerVolumeRowSchema>

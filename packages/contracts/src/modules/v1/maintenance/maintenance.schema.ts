import { z } from "zod"

export const MaintenanceAudienceEnum = z.enum(["all", "enp", "client"])

export const MaintenanceWindowSchema = z.object({
	id: z.string(),
	title: z.string(),
	message: z.string(),
	audience: MaintenanceAudienceEnum,
	startsAt: z.string(),
	endsAt: z.string(),
	durationMinutes: z.number().int().positive(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const CreateMaintenanceWindowSchema = z
	.object({
		title: z.string().min(1).max(120),
		message: z.string().min(1).max(2000),
		audience: MaintenanceAudienceEnum.default("all"),
		startsAt: z.string().datetime(),
		endsAt: z.string().datetime(),
	})
	.refine(
		v => new Date(v.endsAt).getTime() > new Date(v.startsAt).getTime(),
		"endsAt must be after startsAt"
	)

export const ListMaintenanceWindowsInputSchema = z.object({
	includePast: z.coerce.boolean().optional().default(false),
})

export const UserMaintenanceNoticesInputSchema = z.object({
	lookaheadDays: z.coerce.number().int().positive().max(30).optional().default(14),
})

export type MaintenanceAudience = z.infer<typeof MaintenanceAudienceEnum>
export type MaintenanceWindow = z.infer<typeof MaintenanceWindowSchema>
export type CreateMaintenanceWindowInput = z.infer<typeof CreateMaintenanceWindowSchema>

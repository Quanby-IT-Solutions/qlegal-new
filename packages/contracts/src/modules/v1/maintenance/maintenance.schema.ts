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

/** No filters — returns all active scheduled maintenance for the user's audience. */
export const UserMaintenanceNoticesInputSchema = z.object({}).default({})

export const MaintenanceWindowIdSchema = z.object({
	id: z.string().min(1),
})

export const MaintenanceDismissResponseSchema = z.object({
	ok: z.literal(true),
})

/** Live maintenance-mode kill-switch state (public). */
export const MaintenanceStatusSchema = z.object({
	enabled: z.boolean(),
	message: z.string().nullable(),
	/**
	 * BEN-4 — the oldest build still allowed to run, per platform (NFR-REL-02).
	 *
	 * Published on this route because it is already **public**: a user on a build below the
	 * minimum cannot authenticate to find out they are below it.
	 *
	 * Null means no minimum. The app treats an absent or unparseable value as permission to
	 * run — refusing over a formatting mistake in our own version string would be a total
	 * outage for every user at once, caused by us.
	 */
	minimumIosVersion: z.string().nullable().optional(),
	minimumAndroidVersion: z.string().nullable().optional(),
})

/** Admin payload to toggle the live maintenance-mode kill switch. */
export const SetMaintenanceModeSchema = z.object({
	enabled: z.boolean(),
	message: z.string().max(2000).optional(),
	/**
	 * BEN-4 — set the per-platform minimum. Dotted numerals only, so a typo cannot become a
	 * version nobody can satisfy. Explicit `null` clears it.
	 */
	minimumIosVersion: z
		.string()
		.regex(/^\d+(\.\d+)*$/, "minimum version must be dotted numerals")
		.max(32)
		.nullable()
		.optional(),
	minimumAndroidVersion: z
		.string()
		.regex(/^\d+(\.\d+)*$/, "minimum version must be dotted numerals")
		.max(32)
		.nullable()
		.optional(),
})

export type MaintenanceAudience = z.infer<typeof MaintenanceAudienceEnum>
export type MaintenanceWindow = z.infer<typeof MaintenanceWindowSchema>
export type CreateMaintenanceWindowInput = z.infer<typeof CreateMaintenanceWindowSchema>
export type MaintenanceStatus = z.infer<typeof MaintenanceStatusSchema>
export type SetMaintenanceModeInput = z.infer<typeof SetMaintenanceModeSchema>

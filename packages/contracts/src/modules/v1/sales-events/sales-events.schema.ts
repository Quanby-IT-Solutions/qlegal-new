import { z } from "zod"

const DateLikeSchema = z
	.union([z.date(), z.string().datetime()])
	.transform(value => (typeof value === "string" ? new Date(value) : value))

const OptionalDateLikeSchema = DateLikeSchema.optional().nullable()

export const SalesEventStatusSchema = z.enum(["draft", "active", "ended", "archived"])

export const SalesEventIdSchema = z.object({
	id: z.string().min(1),
})

export const SalesEventPublicTokenSchema = z
	.string()
	.min(32)
	.max(200)
	.regex(/^[A-Za-z0-9_-]+$/)

export const SalesEventPublicTokenInputSchema = z.object({
	token: SalesEventPublicTokenSchema,
})

export const SalesEventSchema = z.object({
	id: z.string().min(1),
	name: z.string().trim().min(1, "Event name is required").max(255),
	description: z.string().max(2000).nullable(),
	location: z.string().max(255).nullable(),
	startsAt: z.union([DateLikeSchema, z.null()]),
	endsAt: z.union([DateLikeSchema, z.null()]),
	status: SalesEventStatusSchema,
	createdByUserId: z.string().min(1),
	updatedByUserId: z.string().min(1).nullable(),
	createdAt: DateLikeSchema,
	updatedAt: DateLikeSchema,
})

export const SalesEventQrMetadataSchema = z.object({
	id: z.string().min(1),
	eventId: z.string().min(1),
	url: z.string().url().nullable(),
	expiresAt: z.union([DateLikeSchema, z.null()]),
	revokedAt: z.union([DateLikeSchema, z.null()]),
	createdAt: DateLikeSchema,
	updatedAt: DateLikeSchema,
})

export const SalesEventListRowSchema = SalesEventSchema.pick({
	id: true,
	name: true,
	description: true,
	location: true,
	startsAt: true,
	endsAt: true,
	status: true,
	createdAt: true,
	updatedAt: true,
}).extend({
	uniqueSignIns: z.number().int().nonnegative(),
	scanCount: z.number().int().nonnegative(),
	activeQrCode: SalesEventQrMetadataSchema.nullable(),
})

export const SalesEventDetailSchema = SalesEventSchema.extend({
	uniqueSignIns: z.number().int().nonnegative(),
	scanCount: z.number().int().nonnegative(),
	activeQrCode: SalesEventQrMetadataSchema.nullable(),
})

export const CreateSalesEventSchema = z
	.object({
		name: z.string().trim().min(1, "Event name is required").max(255),
		description: z.string().max(2000).optional().nullable(),
		location: z.string().max(255).optional().nullable(),
		startsAt: OptionalDateLikeSchema,
		endsAt: OptionalDateLikeSchema,
		status: SalesEventStatusSchema.optional().default("draft"),
	})
	.superRefine((value, ctx) => {
		if (value.startsAt && value.endsAt && value.endsAt < value.startsAt) {
			ctx.addIssue({
				code: "custom",
				message: "End date must be after start date",
				path: ["endsAt"],
			})
		}
	})

export const UpdateSalesEventSchema = SalesEventIdSchema.extend({
	name: z.string().trim().min(1, "Event name is required").max(255).optional(),
	description: z.string().max(2000).nullable().optional(),
	location: z.string().max(255).nullable().optional(),
	startsAt: OptionalDateLikeSchema,
	endsAt: OptionalDateLikeSchema,
	status: SalesEventStatusSchema.optional(),
}).superRefine((value, ctx) => {
	const updateKeys = ["name", "description", "location", "startsAt", "endsAt", "status"] as const
	if (!updateKeys.some(key => key in value)) {
		ctx.addIssue({
			code: "custom",
			message: "At least one event field is required",
		})
	}
	if (value.startsAt && value.endsAt && value.endsAt < value.startsAt) {
		ctx.addIssue({
			code: "custom",
			message: "End date must be after start date",
			path: ["endsAt"],
		})
	}
})

export const ListSalesEventsInputSchema = z
	.object({
		status: SalesEventStatusSchema.optional(),
	})
	.optional()
	.default({})

export const CreateSalesEventQrSchema = SalesEventIdSchema.extend({
	expiresAt: OptionalDateLikeSchema,
})

export const CreateSalesEventQrResultSchema = z.object({
	eventId: z.string().min(1),
	qrCodeId: z.string().min(1),
	url: z.string().url(),
	expiresAt: z.union([DateLikeSchema, z.null()]),
})

export const RevokeSalesEventQrResultSchema = z.object({
	eventId: z.string().min(1),
	revoked: z.literal(true),
})

export const DeleteSalesEventResultSchema = z.object({
	id: z.string().min(1),
	deleted: z.literal(true),
})

export const PublicSalesEventResolveSchema = z
	.object({
		eventName: z.string().min(1),
		description: z.string().nullable(),
		location: z.string().nullable(),
		startsAt: z.union([DateLikeSchema, z.null()]),
		endsAt: z.union([DateLikeSchema, z.null()]),
		status: SalesEventStatusSchema,
		requiresAuth: z.literal(true),
	})
	.strict()

export const PublicSalesEventSignInResultSchema = z.object({
	eventName: z.string().min(1),
	signedInAt: DateLikeSchema,
	alreadySignedIn: z.boolean(),
	scanCount: z.number().int().positive(),
})

export const SalesEventTimeBucketSchema = z.object({
	label: z.string().min(1),
	startedAt: DateLikeSchema,
	uniqueSignIns: z.number().int().nonnegative(),
	scanCount: z.number().int().nonnegative(),
})

export const SalesEventStatsSchema = z.object({
	eventId: z.string().min(1),
	uniqueSignIns: z.number().int().nonnegative(),
	scanCount: z.number().int().nonnegative(),
	todaySignIns: z.number().int().nonnegative(),
	last24HourSignIns: z.number().int().nonnegative(),
	scanToUniqueRate: z.number().nonnegative(),
	buckets: z.array(SalesEventTimeBucketSchema),
})

export type SalesEventStatus = z.infer<typeof SalesEventStatusSchema>
export type SalesEvent = z.infer<typeof SalesEventSchema>
export type SalesEventListRow = z.infer<typeof SalesEventListRowSchema>
export type SalesEventDetail = z.infer<typeof SalesEventDetailSchema>
export type CreateSalesEventInput = z.infer<typeof CreateSalesEventSchema>
export type UpdateSalesEventInput = z.infer<typeof UpdateSalesEventSchema>
export type SalesEventStats = z.infer<typeof SalesEventStatsSchema>

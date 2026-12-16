import { z } from "zod"

/** A browser PushSubscription (`subscription.toJSON()`) plus an optional user agent label. */
export const PushSubscriptionInputSchema = z.object({
	endpoint: z.string().url().max(2048),
	keys: z.object({
		p256dh: z.string().min(1).max(512),
		auth: z.string().min(1).max(256),
	}),
	userAgent: z.string().max(512).optional(),
})

export const PushUnsubscribeInputSchema = z.object({
	endpoint: z.string().url().max(2048),
})

export const PushSubscriptionResultSchema = z.object({
	ok: z.boolean(),
})

export type PushSubscriptionInput = z.infer<typeof PushSubscriptionInputSchema>
export type PushUnsubscribeInput = z.infer<typeof PushUnsubscribeInputSchema>
export type PushSubscriptionResult = z.infer<typeof PushSubscriptionResultSchema>

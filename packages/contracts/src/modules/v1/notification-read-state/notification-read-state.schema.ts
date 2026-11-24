import { z } from "zod"

/** Ids of bell items, e.g. `payment-<appointmentId>` or `review-open-<reviewId>`. */
const NotificationIdSchema = z.string().trim().min(1).max(200)

/** Cap on remembered one-by-one reads; older ones fall away once they leave the bell. */
export const NOTIFICATION_READ_IDS_MAX = 500

/**
 * What a user has already seen in the notification bell.
 *
 * `readAllAt` is epoch milliseconds (0 when never marked): everything that happened up to
 * then is read. `readIds` are items opened one by one since.
 */
export const NotificationReadStateSchema = z.object({
	readAllAt: z.number().int().nonnegative(),
	readIds: z.array(z.string()),
})

export const MarkNotificationReadInputSchema = z.object({
	id: NotificationIdSchema,
	/** Ids still in the bell, so reads for items that have gone can be forgotten. */
	currentIds: z.array(NotificationIdSchema).max(NOTIFICATION_READ_IDS_MAX),
})

export type NotificationReadState = z.infer<typeof NotificationReadStateSchema>
export type MarkNotificationReadInput = z.infer<typeof MarkNotificationReadInputSchema>

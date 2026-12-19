import { z } from "zod"

/** Short-lived playback URL for the landing-page product demo MP4. */
export const HomeDemoVideoSchema = z.object({
	url: z.url(),
	expiresInSeconds: z.number().int().positive(),
})

/** Customer reviews are collected on the support site (Dec 19, 2026). */
export const CUSTOMER_SERVICE_REVIEW_URL = "https://support.notario.ph/reviews"

/** Public live facility snapshot. Counts only — no names or session details. */
export const LiveFacilityAnalyticsSchema = z.object({
	generatedAt: z.string().datetime({ offset: true }),
	/** Mean session length for notarizations that ended in the last 30 days. Null when none finished. */
	averageNotarizationSeconds: z.number().int().nonnegative().nullable(),
	averageSampleSize: z.number().int().nonnegative(),
	/** Online ENPs whose services include consultation. */
	lawyersOnline: z.number().int().nonnegative(),
	/** Online ENPs whose services include notarization, or who have not chosen services yet. */
	enpsOnline: z.number().int().nonnegative(),
	consultationsOngoing: z.number().int().nonnegative(),
	notarizationsOngoing: z.number().int().nonnegative(),
	reviewUrl: z.literal(CUSTOMER_SERVICE_REVIEW_URL),
})

export type HomeDemoVideo = z.infer<typeof HomeDemoVideoSchema>
export type LiveFacilityAnalytics = z.infer<typeof LiveFacilityAnalyticsSchema>

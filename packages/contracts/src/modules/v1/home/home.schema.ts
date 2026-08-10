import { z } from "zod"

/** Short-lived playback URL for the landing-page product demo MP4. */
export const HomeDemoVideoSchema = z.object({
	url: z.url(),
	expiresInSeconds: z.number().int().positive(),
})

export type HomeDemoVideo = z.infer<typeof HomeDemoVideoSchema>

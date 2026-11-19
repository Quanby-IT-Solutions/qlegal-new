import { z } from "zod"

/**
 * T-008 design §4A.3: the caller's own sign-in sessions. No session tokens reach the browser
 * (Better Auth's client `listSessions` returns them), and there is no `userId` input anywhere.
 */
export const AccountSessionSchema = z.object({
	id: z.string(),
	current: z.boolean(),
	/** "Chrome on Windows", parsed server-side from the user agent. */
	device: z.string(),
	kind: z.enum(["desktop", "mobile", "unknown"]),
	/** "203.177.x.x"; empty when unknown. */
	ipMasked: z.string(),
	/** Null when there's no IP geolocation (the row shows only the IP). */
	location: z.string().nullable(),
	createdAt: z.string(),
	/** `sessions.updated_at`. */
	lastActiveAt: z.string(),
})
export type AccountSession = z.infer<typeof AccountSessionSchema>

/** Current session first, then most recently active; expired sessions excluded. */
export const AccountSessionListSchema = z.object({ items: z.array(AccountSessionSchema) })
export type AccountSessionList = z.infer<typeof AccountSessionListSchema>

export const RevokeAccountSessionInputSchema = z.object({ sessionId: z.string().min(1).max(200) })
export type RevokeAccountSessionInput = z.infer<typeof RevokeAccountSessionInputSchema>

export const RevokeAccountSessionResultSchema = z.object({ ok: z.literal(true) })

export const RevokeOtherAccountSessionsResultSchema = z.object({ revoked: z.number().int() })
export type RevokeOtherAccountSessionsResult = z.infer<
	typeof RevokeOtherAccountSessionsResultSchema
>

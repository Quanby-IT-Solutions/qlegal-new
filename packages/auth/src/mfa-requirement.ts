import { eq } from "drizzle-orm"

import { createDBClient } from "@repo/db/client"
import { users } from "@repo/db/schema"

const CACHE_TTL_MS = 15_000

const cache = new Map<string, { enabled: boolean; at: number }>()

/**
 * Whether this user has email OTP MFA enabled in Settings → Security.
 * New users default to MFA on (column default + auth create hooks). Missing rows and DB read
 * failures still treat as off so an outage cannot lock everyone out of sign-in.
 * Cached briefly so session hooks / guards do not hit the DB every call.
 */
export async function isEmailMfaRequiredForUser(userId: string): Promise<boolean> {
	const now = Date.now()
	const hit = cache.get(userId)
	if (hit && now - hit.at < CACHE_TTL_MS) return hit.enabled

	try {
		const db = createDBClient()
		const [row] = await db
			.select({ enabled: users.emailMfaEnabled })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const enabled = row?.enabled ?? false
		cache.set(userId, { enabled, at: now })
		return enabled
	} catch {
		// Fail open: an unreadable flag must not block every sign-in.
		return false
	}
}

/** Clear the in-process cache after a user toggles MFA in settings. */
export function invalidateEmailMfaPreferenceCache(userId?: string): void {
	if (userId) cache.delete(userId)
	else cache.clear()
}

/** @deprecated Use {@link isEmailMfaRequiredForUser}. Always returns false (no global gate). */
export async function isEmailMfaRequired(): Promise<boolean> {
	return false
}

/** @deprecated Use {@link invalidateEmailMfaPreferenceCache}. */
export function invalidateEmailMfaRequirementCache(): void {
	cache.clear()
}

export const EMAIL_MFA_MODE_ROW_ID = "singleton"

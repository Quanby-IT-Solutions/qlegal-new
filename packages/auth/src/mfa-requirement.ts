import { eq } from "drizzle-orm"

import { createDBClient } from "@repo/db/client"
import { platformModuleFlags, users } from "@repo/db/schema"

const CACHE_TTL_MS = 15_000

const cache = new Map<string, { enabled: boolean; at: number }>()

/** Platform roles that never go through the email OTP step, regardless of their stored preference. */
const MFA_EXEMPT_PLATFORM_ROLES = new Set<string>([
	"secretary",
	"super_admin",
	"admin",
	"sub_org_admin",
])

/**
 * Platform roles whose stored MFA preference is ignored. Operations Admin (`maxwell`) is
 * deliberately NOT exempt (T-008 §4A): its preference is enforced, default on.
 */
export function isMfaExemptPlatformRole(role: string | null | undefined): boolean {
	return role ? MFA_EXEMPT_PLATFORM_ROLES.has(role) : false
}

/**
 * Whether this user has email OTP MFA enabled in Settings → Security.
 * Secretaries, enterprise admins, super admins, and admins are always exempt.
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
			.select({ enabled: users.emailMfaEnabled, platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const exempt = isMfaExemptPlatformRole(row?.platformRole)
		const enabled = !exempt && (row?.enabled ?? false)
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

/**
 * Super-admin default for new accounts (`platform_module_flags.email_mfa_default_enabled`).
 * Missing row or read failure falls back to on, matching the column default.
 */
export async function getEmailMfaDefaultEnabled(): Promise<boolean> {
	try {
		const db = createDBClient()
		const [row] = await db
			.select({ enabled: platformModuleFlags.emailMfaDefaultEnabled })
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, "singleton"))
			.limit(1)
		return row?.enabled ?? true
	} catch {
		return true
	}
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

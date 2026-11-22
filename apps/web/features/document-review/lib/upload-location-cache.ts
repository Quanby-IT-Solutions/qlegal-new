/**
 * In-memory convenience cache for a successful upload location check.
 *
 * - Successes only: a failure is never stored (except consultation soft-continue
 *   outside the Philippines, which stores `isInPhilippines: false`).
 * - Keyed by user id, so a different user never inherits the result.
 * - Memory only (a page reload clears it). Coordinates are never stored here, just an expiry
 *   and whether the client was in the Philippines (for consultation pricing).
 * - It only decides whether the browser can skip the verification modal. The server record is
 *   what enforcement relies on.
 */

export const UPLOAD_LOCATION_CACHE_TTL_MS = 10 * 60 * 1000

type UploadLocationCacheEntry = {
	until: number
	isInPhilippines: boolean
}

const verifiedByUser = new Map<string, UploadLocationCacheEntry>()

export function markUploadLocationVerified(
	userId: string | null | undefined,
	now: number = Date.now(),
	options?: { isInPhilippines?: boolean | null }
): void {
	if (!userId) return
	verifiedByUser.set(userId, {
		until: now + UPLOAD_LOCATION_CACHE_TTL_MS,
		// Soft consultation continue outside PH passes false; otherwise treat as in PH.
		isInPhilippines: options?.isInPhilippines !== false,
	})
}

export function hasFreshUploadLocationVerification(
	userId: string | null | undefined,
	now: number = Date.now()
): boolean {
	if (!userId) return false
	const entry = verifiedByUser.get(userId)
	if (!entry) return false
	if (now >= entry.until) {
		verifiedByUser.delete(userId)
		return false
	}
	return true
}

/**
 * Cached Philippines decision for consultation Qredit estimates.
 * Returns `null` when there is no fresh verification for this user.
 */
export function getUploadLocationIsInPhilippines(
	userId: string | null | undefined,
	now: number = Date.now()
): boolean | null {
	if (!userId) return null
	const entry = verifiedByUser.get(userId)
	if (!entry) return null
	if (now >= entry.until) {
		verifiedByUser.delete(userId)
		return null
	}
	return entry.isInPhilippines
}

/** Clears one user, or everyone when no id is given (logout, stale server rejection). */
export function clearUploadLocationVerification(userId?: string | null): void {
	if (userId) verifiedByUser.delete(userId)
	else verifiedByUser.clear()
}

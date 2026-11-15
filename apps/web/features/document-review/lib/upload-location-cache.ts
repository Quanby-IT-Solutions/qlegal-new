/**
 * In-memory convenience cache for a successful upload location check.
 *
 * - Successes only: a failure is never stored.
 * - Keyed by user id, so a different user never inherits the result.
 * - Memory only (a page reload clears it). Coordinates are never stored here, just an expiry.
 * - It only decides whether the browser can skip the verification modal. The server record is
 *   what enforcement relies on.
 */

export const UPLOAD_LOCATION_CACHE_TTL_MS = 10 * 60 * 1000

const verifiedUntilByUser = new Map<string, number>()

export function markUploadLocationVerified(
	userId: string | null | undefined,
	now: number = Date.now()
): void {
	if (!userId) return
	verifiedUntilByUser.set(userId, now + UPLOAD_LOCATION_CACHE_TTL_MS)
}

export function hasFreshUploadLocationVerification(
	userId: string | null | undefined,
	now: number = Date.now()
): boolean {
	if (!userId) return false
	const until = verifiedUntilByUser.get(userId)
	if (until === undefined) return false
	if (now >= until) {
		verifiedUntilByUser.delete(userId)
		return false
	}
	return true
}

/** Clears one user, or everyone when no id is given (logout, stale server rejection). */
export function clearUploadLocationVerification(userId?: string | null): void {
	if (userId) verifiedUntilByUser.delete(userId)
	else verifiedUntilByUser.clear()
}

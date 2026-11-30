/** Refresh the app-held join JWT this long before `exp` so remounts stay valid. */
export const LIVEKIT_TOKEN_REFRESH_SKEW_MS = 5 * 60_000

/** Ignore cached join tokens with less than this much life left. */
export const LIVEKIT_TOKEN_MIN_REMAINING_MS = 60_000

/**
 * Reads `exp` from a LiveKit JWT without verifying the signature (client-side only).
 * Load-test mock tokens are not JWTs and return null.
 */
export function readLiveKitJwtExpiresAtMs(token: string): number | null {
	const parts = token.split(".")
	if (parts.length < 2) return null
	const segment = parts[1]
	if (!segment) return null
	try {
		const normalized = segment.replace(/-/g, "+").replace(/_/g, "/")
		const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=")
		const payload = JSON.parse(atob(padded)) as { exp?: unknown }
		if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) return null
		return payload.exp * 1000
	} catch {
		return null
	}
}

/** True when the token can still authenticate a fresh LiveKit `connect()`. */
export function isLiveKitJoinTokenFresh(
	token: string,
	nowMs = Date.now(),
	minRemainingMs = LIVEKIT_TOKEN_MIN_REMAINING_MS
): boolean {
	const expiresAtMs = readLiveKitJwtExpiresAtMs(token)
	// Non-JWT tokens (load-test mocks) are treated as always usable.
	if (expiresAtMs === null || expiresAtMs === undefined) return true
	return expiresAtMs - nowMs >= minRemainingMs
}

/** Delay until a silent re-mint should run; null when the token has no `exp`. */
export function liveKitTokenRefreshDelayMs(
	token: string,
	nowMs = Date.now(),
	skewMs = LIVEKIT_TOKEN_REFRESH_SKEW_MS
): number | null {
	const expiresAtMs = readLiveKitJwtExpiresAtMs(token)
	if (expiresAtMs === null || expiresAtMs === undefined) return null
	return Math.max(0, expiresAtMs - skewMs - nowMs)
}

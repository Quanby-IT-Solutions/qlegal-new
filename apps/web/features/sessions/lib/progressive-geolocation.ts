/**
 * Progressive geolocation acquisition for lobby / presence gates.
 * Attempt 0 prefers a fresh high-accuracy fix; attempt 1+ allows a recent
 * network/cached fix after POSITION_UNAVAILABLE or TIMEOUT.
 */

export const GEO_TRANSIENT_ERROR_CODES = new Set([2, 3]) // POSITION_UNAVAILABLE, TIMEOUT

export const GEO_PROGRESSIVE_MAX_ATTEMPTS = 2

export function buildProgressiveGeolocationOptions(
	attempt: number,
	timeoutMs: number
): PositionOptions {
	if (attempt <= 0) {
		return { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 }
	}
	return {
		enableHighAccuracy: false,
		timeout: timeoutMs,
		maximumAge: 60_000,
	}
}

/** True when a geo error should trigger a silent next attempt instead of the dialog. */
export function shouldSilentRetryGeolocationError(
	errorCode: number,
	attempt: number,
	maxAttempts = GEO_PROGRESSIVE_MAX_ATTEMPTS
): boolean {
	if (errorCode === 1) return false // permission denied — show dialog immediately
	if (!GEO_TRANSIENT_ERROR_CODES.has(errorCode)) return false
	return attempt + 1 < maxAttempts
}

/** Map browser GeolocationPositionError.code to lobby location status after retries are exhausted. */
export function locationStatusFromGeoErrorCode(
	errorCode: number
): "permission_denied" | "unavailable" | "timeout" | "error" {
	if (errorCode === 1) return "permission_denied"
	if (errorCode === 2) return "unavailable"
	if (errorCode === 3) return "timeout"
	return "error"
}

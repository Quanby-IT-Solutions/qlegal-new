import type { GeolocationAcquisitionOptions } from "@/core/hooks/use-geolocation"

/**
 * Progressive geolocation acquisition for lobby / presence gates.
 * Attempt 0 prefers a fresh high-accuracy fix; attempt 1+ allows a recent
 * network/cached fix after POSITION_UNAVAILABLE or TIMEOUT.
 */

export const GEO_ACQUISITION_TIMEOUT_MS = 45_000

export function buildLobbyGeolocationOptions(input: {
	targetAccuracyMeters: number
	timeoutMs: number
	cycle: number
}): GeolocationAcquisitionOptions {
	return {
		enableHighAccuracy: true,
		timeout: input.timeoutMs,
		maximumAge: 0,
		targetAccuracyMeters: input.targetAccuracyMeters,
		acquisitionTimeoutMs: input.timeoutMs,
		cycle: input.cycle,
	}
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

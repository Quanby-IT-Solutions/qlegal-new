import { describe, expect, it } from "vitest"

import {
	GEO_PROGRESSIVE_MAX_ATTEMPTS,
	buildProgressiveGeolocationOptions,
	locationStatusFromGeoErrorCode,
	shouldSilentRetryGeolocationError,
} from "./progressive-geolocation"

describe("buildProgressiveGeolocationOptions", () => {
	it("uses high accuracy and zero cache age on attempt 0", () => {
		expect(buildProgressiveGeolocationOptions(0, 60_000)).toEqual({
			enableHighAccuracy: true,
			timeout: 60_000,
			maximumAge: 0,
		})
	})

	it("allows recent cached network location on later attempts", () => {
		expect(buildProgressiveGeolocationOptions(1, 45_000)).toEqual({
			enableHighAccuracy: false,
			timeout: 45_000,
			maximumAge: 60_000,
		})
	})
})

describe("shouldSilentRetryGeolocationError", () => {
	it("does not silent-retry permission denied", () => {
		expect(shouldSilentRetryGeolocationError(1, 0)).toBe(false)
	})

	it("silent-retries POSITION_UNAVAILABLE on attempt 0", () => {
		expect(shouldSilentRetryGeolocationError(2, 0)).toBe(true)
	})

	it("silent-retries TIMEOUT on attempt 0", () => {
		expect(shouldSilentRetryGeolocationError(3, 0)).toBe(true)
	})

	it("does not silent-retry on the final progressive attempt", () => {
		expect(shouldSilentRetryGeolocationError(2, GEO_PROGRESSIVE_MAX_ATTEMPTS - 1)).toBe(false)
		expect(shouldSilentRetryGeolocationError(3, 1)).toBe(false)
	})

	it("does not silent-retry unknown error codes", () => {
		expect(shouldSilentRetryGeolocationError(0, 0)).toBe(false)
		expect(shouldSilentRetryGeolocationError(99, 0)).toBe(false)
	})
})

describe("locationStatusFromGeoErrorCode", () => {
	it("maps browser codes to lobby dialog statuses", () => {
		expect(locationStatusFromGeoErrorCode(1)).toBe("permission_denied")
		expect(locationStatusFromGeoErrorCode(2)).toBe("unavailable")
		expect(locationStatusFromGeoErrorCode(3)).toBe("timeout")
		expect(locationStatusFromGeoErrorCode(0)).toBe("error")
	})
})

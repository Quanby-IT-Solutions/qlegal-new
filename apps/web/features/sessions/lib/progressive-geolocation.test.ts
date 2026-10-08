import { describe, expect, it } from "vitest"

import {
	buildLobbyGeolocationOptions,
	locationStatusFromGeoErrorCode,
} from "./progressive-geolocation"

describe("buildLobbyGeolocationOptions", () => {
	it("builds high-accuracy no-cache acquisition options for lobby GPS", () => {
		expect(
			buildLobbyGeolocationOptions({ targetAccuracyMeters: 200, timeoutMs: 45_000, cycle: 3 })
		).toEqual({
			enableHighAccuracy: true,
			timeout: 45_000,
			maximumAge: 0,
			targetAccuracyMeters: 200,
			acquisitionTimeoutMs: 45_000,
			cycle: 3,
		})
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

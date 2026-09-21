import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useGeolocation } from "./use-geolocation"

type SuccessCallback = (position: GeolocationPosition) => void
type ErrorCallback = (error: GeolocationPositionError) => void

const STABLE_OPTIONS: PositionOptions = {
	enableHighAccuracy: true,
	timeout: 1000,
	maximumAge: 0,
}

function mockPosition(accuracy = 10): GeolocationPosition {
	return {
		coords: {
			latitude: 14.6,
			longitude: 121.0,
			accuracy,
			altitude: null,
			altitudeAccuracy: null,
			heading: null,
			speed: null,
			toJSON: () => ({}),
		},
		timestamp: Date.now(),
		toJSON: () => ({}),
	} as GeolocationPosition
}

function mockError(code: number, message = "fail"): GeolocationPositionError {
	return { code, message, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }
}

async function flushMicrotasks() {
	await act(async () => {
		await Promise.resolve()
	})
}

describe("useGeolocation", () => {
	const getCurrentPosition = vi.fn()
	const watchPosition = vi.fn()
	const clearWatch = vi.fn()

	beforeEach(() => {
		getCurrentPosition.mockReset()
		watchPosition.mockReset()
		clearWatch.mockReset()
		watchPosition.mockReturnValue(42)

		vi.stubGlobal("navigator", {
			geolocation: {
				getCurrentPosition,
				watchPosition,
				clearWatch,
			},
		})
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("starts watchPosition only after getCurrentPosition succeeds", async () => {
		let onSuccess: SuccessCallback | undefined
		getCurrentPosition.mockImplementation((success: SuccessCallback) => {
			onSuccess = success
		})

		const { result } = renderHook(() => useGeolocation(STABLE_OPTIONS))

		await flushMicrotasks()
		expect(getCurrentPosition).toHaveBeenCalledTimes(1)
		expect(watchPosition).not.toHaveBeenCalled()
		expect(result.current.isLoading).toBe(true)

		await act(async () => {
			onSuccess?.(mockPosition())
		})

		expect(result.current.position?.coords.latitude).toBe(14.6)
		expect(result.current.error).toBeNull()
		expect(watchPosition).toHaveBeenCalledTimes(1)
	})

	it("does not clear a successful position when a later error arrives", async () => {
		let onSuccess: SuccessCallback | undefined
		getCurrentPosition.mockImplementation((success: SuccessCallback) => {
			onSuccess = success
		})

		const { result } = renderHook(() => useGeolocation(STABLE_OPTIONS))
		await flushMicrotasks()

		await act(async () => {
			onSuccess?.(mockPosition())
		})

		expect(result.current.position).not.toBeNull()

		const onError = getCurrentPosition.mock.calls[0]?.[1] as ErrorCallback | undefined
		await act(async () => {
			onError?.(mockError(2, "POSITION_UNAVAILABLE"))
		})

		expect(result.current.position?.coords.latitude).toBe(14.6)
		expect(result.current.error).toBeNull()
	})

	it("surfaces getCurrentPosition errors when no fix exists yet", async () => {
		let onError: ErrorCallback | undefined
		getCurrentPosition.mockImplementation((_success: SuccessCallback, error: ErrorCallback) => {
			onError = error
		})

		const { result } = renderHook(() => useGeolocation(STABLE_OPTIONS))
		await flushMicrotasks()

		await act(async () => {
			onError?.(mockError(2, "POSITION_UNAVAILABLE"))
		})

		expect(result.current.position).toBeNull()
		expect(result.current.error?.code).toBe(2)
		expect(watchPosition).not.toHaveBeenCalled()
	})
})

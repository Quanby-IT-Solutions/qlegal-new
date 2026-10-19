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

	it("starts watchPosition immediately", async () => {
		let onSuccess: SuccessCallback | undefined
		watchPosition.mockImplementation((success: SuccessCallback) => {
			onSuccess = success
			return 42
		})

		const { result } = renderHook(() => useGeolocation(STABLE_OPTIONS))

		await flushMicrotasks()
		expect(getCurrentPosition).not.toHaveBeenCalled()
		expect(watchPosition).toHaveBeenCalledTimes(1)
		expect(result.current.isLoading).toBe(true)

		await act(async () => {
			onSuccess?.(mockPosition())
		})

		expect(result.current.position?.coords.latitude).toBe(14.6)
		expect(result.current.error).toBeNull()
	})

	it("does not clear a successful position when a later error arrives", async () => {
		let onSuccess: SuccessCallback | undefined
		let onError: ErrorCallback | undefined
		watchPosition.mockImplementation((success: SuccessCallback, error: ErrorCallback) => {
			onSuccess = success
			onError = error
			return 42
		})

		const { result } = renderHook(() => useGeolocation(STABLE_OPTIONS))
		await flushMicrotasks()

		await act(async () => {
			onSuccess?.(mockPosition())
		})

		expect(result.current.position).not.toBeNull()

		await act(async () => {
			onError?.(mockError(2, "POSITION_UNAVAILABLE"))
		})

		expect(result.current.position?.coords.latitude).toBe(14.6)
		expect(result.current.error).toBeNull()
	})

	it("surfaces getCurrentPosition errors when no fix exists yet", async () => {
		let onError: ErrorCallback | undefined
		watchPosition.mockImplementation((_success: SuccessCallback, error: ErrorCallback) => {
			onError = error
			return 42
		})

		const { result } = renderHook(() => useGeolocation(STABLE_OPTIONS))
		await flushMicrotasks()

		await act(async () => {
			onError?.(mockError(2, "POSITION_UNAVAILABLE"))
		})

		expect(result.current.position).toBeNull()
		expect(result.current.error?.code).toBe(2)
		expect(watchPosition).toHaveBeenCalledTimes(1)
	})

	it("starts watchPosition immediately and keeps the most accurate fix", async () => {
		let onSuccess: SuccessCallback | undefined
		watchPosition.mockImplementation((success: SuccessCallback) => {
			onSuccess = success
			return 42
		})

		const { result } = renderHook(() =>
			useGeolocation({
				enableHighAccuracy: true,
				maximumAge: 0,
				timeout: 45_000,
				targetAccuracyMeters: 200,
			})
		)

		await flushMicrotasks()
		expect(getCurrentPosition).not.toHaveBeenCalled()
		expect(watchPosition).toHaveBeenCalledTimes(1)

		await act(async () => {
			onSuccess?.(mockPosition(900))
		})
		expect(result.current.position?.coords.accuracy).toBe(900)
		expect(result.current.bestPosition?.coords.accuracy).toBe(900)

		await act(async () => {
			onSuccess?.(mockPosition(120))
		})
		expect(result.current.position?.coords.accuracy).toBe(120)
		expect(result.current.bestPosition?.coords.accuracy).toBe(120)
	})

	it("marks acquisition timed out while retaining the best observed position", async () => {
		vi.useFakeTimers()
		try {
			let onSuccess: SuccessCallback | undefined
			watchPosition.mockImplementation((success: SuccessCallback) => {
				onSuccess = success
				return 42
			})

			const { result } = renderHook(() =>
				useGeolocation({ acquisitionTimeoutMs: 10_000, targetAccuracyMeters: 200 })
			)

			await flushMicrotasks()
			await act(async () => {
				onSuccess?.(mockPosition(750))
			})
			await act(async () => {
				vi.advanceTimersByTime(10_000)
			})

			expect(result.current.isTimedOut).toBe(true)
			expect(result.current.bestPosition?.coords.accuracy).toBe(750)
		} finally {
			vi.useRealTimers()
		}
	})

	it("does not time out after reaching the target accuracy", async () => {
		vi.useFakeTimers()
		try {
			let onSuccess: SuccessCallback | undefined
			watchPosition.mockImplementation((success: SuccessCallback) => {
				onSuccess = success
				return 42
			})

			const { result } = renderHook(() =>
				useGeolocation({ acquisitionTimeoutMs: 10_000, targetAccuracyMeters: 200 })
			)

			await flushMicrotasks()
			await act(async () => {
				onSuccess?.(mockPosition(120))
			})
			await act(async () => {
				vi.advanceTimersByTime(10_000)
			})

			expect(result.current.isTimedOut).toBe(false)
			expect(result.current.bestPosition?.coords.accuracy).toBe(120)
		} finally {
			vi.useRealTimers()
		}
	})

	it("clears the previous watch when cycle changes", async () => {
		const { rerender } = renderHook(({ cycle }) => useGeolocation({ cycle }), {
			initialProps: { cycle: 0 },
		})

		rerender({ cycle: 1 })

		expect(clearWatch).toHaveBeenCalledWith(42)
		expect(watchPosition).toHaveBeenCalledTimes(2)
	})
})

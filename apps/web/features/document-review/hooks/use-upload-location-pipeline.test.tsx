import { act, renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useGeolocation } from "@/core/hooks/use-geolocation"
import { useWebrtcLeakDetection } from "@/core/hooks/use-webrtc-leak-detection"
import {
	useQuickVpnCheck,
	useUploadLocationVerification,
} from "@/features/sessions/api/location-verification.hooks"

import { useUploadLocationPipeline } from "./use-upload-location-pipeline"

vi.mock("@/core/hooks/use-geolocation", () => ({ useGeolocation: vi.fn() }))
vi.mock("@/core/hooks/use-webrtc-leak-detection", () => ({
	isTrustedServerIpForWebrtc: vi.fn(() => true),
	useWebrtcLeakDetection: vi.fn(),
}))
vi.mock("@/features/sessions/api/location-verification.hooks", () => ({
	useUploadLocationVerification: vi.fn(),
	useQuickVpnCheck: vi.fn(),
}))

const mockGeo = vi.mocked(useGeolocation)
const mockWebrtc = vi.mocked(useWebrtcLeakDetection)
const mockVerify = vi.mocked(useUploadLocationVerification)
const mockVpn = vi.mocked(useQuickVpnCheck)

const mutate = vi.fn()
const performVpnCheck = vi.fn(async () => ({ checked: true, isVpn: false }))
const resetVpnCheck = vi.fn()

function position(accuracy = 20): GeolocationPosition {
	return {
		coords: { latitude: 14.6, longitude: 121.0, accuracy },
		timestamp: 0,
	} as GeolocationPosition
}

const noGeo = {
	position: null,
	bestPosition: null,
	error: null,
	isLoading: true,
	isTimedOut: false,
	clearWatch: vi.fn(),
}

type MutateOptions = {
	onSuccess: (result: Record<string, unknown>) => void
	onError: (error: unknown) => void
}

function lastMutateOptions(): MutateOptions {
	return mutate.mock.calls.at(-1)![1] as MutateOptions
}

function setVpn(result: { checked: boolean; isVpn: boolean } | null) {
	mockVpn.mockReturnValue({
		vpnCheckResult: result,
		browserPublicIp: "203.0.113.10",
		isChecking: false,
		performVpnCheck,
		resetVpnCheck,
	} as unknown as ReturnType<typeof useQuickVpnCheck>)
}

describe("useUploadLocationPipeline", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mockVerify.mockReturnValue({ mutate } as unknown as ReturnType<
			typeof useUploadLocationVerification
		>)
		mockWebrtc.mockReturnValue({
			isLeaking: false,
			leakedIps: [],
			expectedIp: null,
			isLoading: false,
		})
		mockGeo.mockReturnValue(noGeo)
		setVpn({ checked: true, isVpn: false })
	})

	it("stays idle, and requests no location, until it is activated", () => {
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: false, vpnDetectionEnabled: false })
		)
		expect(result.current.phase).toBe("idle")
		expect(mockGeo).toHaveBeenLastCalledWith(expect.anything(), false)
		expect(mutate).not.toHaveBeenCalled()
		expect(performVpnCheck).not.toHaveBeenCalled()
	})

	it("uses the 25 s GPS timeout by default", async () => {
		renderHook(() => useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false }))
		await waitFor(() =>
			expect(mockGeo).toHaveBeenCalledWith(
				expect.objectContaining({ timeout: 25_000, acquisitionTimeoutMs: 25_000 }),
				true
			)
		)
	})

	it("verifies an upload location without any appointment and reaches verified", async () => {
		mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1))
		const input = mutate.mock.calls[0]![0] as Record<string, unknown>
		expect(input).toMatchObject({ latitude: 14.6, longitude: 121.0, accuracyMeters: 20 })
		expect(input).not.toHaveProperty("appointmentId")
		expect(result.current.phase).toBe("verifying")

		act(() => lastMutateOptions().onSuccess({ allowed: true, reason: "in_philippines" }))
		expect(result.current.phase).toBe("verified")
	})

	it("submits exactly once per run even as the hook re-renders", async () => {
		mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
		const { rerender } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1))
		rerender()
		rerender()
		expect(mutate).toHaveBeenCalledTimes(1)
	})

	it("maps outside_philippines to its own blocked phase", async () => {
		mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		await waitFor(() => expect(mutate).toHaveBeenCalled())
		act(() => lastMutateOptions().onSuccess({ allowed: false, reason: "outside_philippines" }))
		expect(result.current.phase).toBe("outside_ph")
	})

	it("maps a server VPN verdict to vpn when the VPN lane is on, as the lobby does", async () => {
		mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: true })
		)
		await waitFor(() => expect(mutate).toHaveBeenCalled())
		act(() => lastMutateOptions().onSuccess({ allowed: false, reason: "vpn_detected" }))
		expect(result.current.phase).toBe("vpn")
	})

	it("maps a server vpn_detected refusal to vpn even when the VPN flag is off", async () => {
		mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		await waitFor(() => expect(mutate).toHaveBeenCalled())
		act(() => lastMutateOptions().onSuccess({ allowed: false, reason: "vpn_detected" }))
		expect(result.current.phase).toBe("vpn")
	})

	it("does not read vpn_detected as a block when the server allowed the upload", async () => {
		mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		await waitFor(() => expect(mutate).toHaveBeenCalled())
		act(() => lastMutateOptions().onSuccess({ allowed: true, reason: "in_philippines" }))
		expect(result.current.phase).toBe("verified")
	})

	it.each(["server_error", "google_maps_api_error", "location_unknown", "geolocation_error"])(
		"maps %s to the generic error phase",
		async reason => {
			mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
			const { result } = renderHook(() =>
				useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
			)
			await waitFor(() => expect(mutate).toHaveBeenCalled())
			act(() => lastMutateOptions().onSuccess({ allowed: false, reason }))
			expect(result.current.phase).toBe("error")
		}
	)

	it("maps a failed request to the generic error phase", async () => {
		mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		await waitFor(() => expect(mutate).toHaveBeenCalled())
		act(() => lastMutateOptions().onError(new Error("offline")))
		expect(result.current.phase).toBe("error")
	})

	it("stops at the VPN phase when the quick check finds a VPN, without asking for GPS", async () => {
		setVpn({ checked: true, isVpn: true })
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: true })
		)
		await waitFor(() => expect(result.current.phase).toBe("vpn"))
		expect(mockGeo).not.toHaveBeenLastCalledWith(expect.anything(), true)
		expect(mutate).not.toHaveBeenCalled()
	})

	it("blocks on a WebRTC mismatch only when the server also saw VPN evidence", async () => {
		mockWebrtc.mockReturnValue({
			isLeaking: true,
			leakedIps: ["198.51.100.4"],
			expectedIp: "203.0.113.10",
			isLoading: false,
		})
		mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: true })
		)
		await waitFor(() => expect(mutate).toHaveBeenCalled())
		// A mismatch alone (normal on PH carrier networks) is only a warning.
		act(() =>
			lastMutateOptions().onSuccess({
				allowed: true,
				reason: "in_philippines",
				clientIp: "203.0.113.10",
			})
		)
		await waitFor(() => expect(result.current.phase).toBe("verified"))
	})

	it.each([
		[1, "permission_denied", false],
		[2, "unavailable", false],
		[3, "timeout", false],
		[0, "unavailable", true],
	])("geolocation error %i becomes %s", async (code, phase, unsupported) => {
		mockGeo.mockReturnValue({
			...noGeo,
			isLoading: false,
			error: { code, message: "x" } as GeolocationPositionError,
		})
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		await waitFor(() => expect(result.current.phase).toBe(phase))
		expect(result.current.isUnsupportedGeolocation).toBe(unsupported)
		expect(mutate).not.toHaveBeenCalled()
	})

	it("times out when no fix arrives", async () => {
		mockGeo.mockReturnValue({ ...noGeo, isLoading: false, isTimedOut: true })
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		await waitFor(() => expect(result.current.phase).toBe("timeout"))
	})

	it("ignores a late server result after the pipeline was deactivated", async () => {
		mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
		const { result, rerender } = renderHook(
			({ active }) => useUploadLocationPipeline({ active, vpnDetectionEnabled: false }),
			{ initialProps: { active: true } }
		)
		await waitFor(() => expect(mutate).toHaveBeenCalled())
		const options = lastMutateOptions()
		rerender({ active: false })
		await waitFor(() => expect(result.current.phase).toBe("idle"))
		act(() => options.onSuccess({ allowed: true, reason: "in_philippines" }))
		expect(result.current.phase).toBe("idle")
	})

	it("ignores a stale result after Retry started a new run", async () => {
		mockGeo.mockReturnValue({ ...noGeo, position: position(), bestPosition: position() })
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1))
		act(() => lastMutateOptions().onSuccess({ allowed: false, reason: "outside_philippines" }))
		expect(result.current.phase).toBe("outside_ph")
		const firstRun = lastMutateOptions()

		act(() => result.current.retry())
		await waitFor(() => expect(mutate).toHaveBeenCalledTimes(2))
		// A straggler from the first run must not touch the second.
		act(() => firstRun.onSuccess({ allowed: true, reason: "in_philippines" }))
		expect(result.current.phase).toBe("verifying")
		act(() => lastMutateOptions().onSuccess({ allowed: true, reason: "in_philippines" }))
		expect(result.current.phase).toBe("verified")
	})

	it("accepts a browser-provided position after permission recovery", async () => {
		mockGeo.mockReturnValue({
			...noGeo,
			isLoading: false,
			error: { code: 1, message: "denied" } as GeolocationPositionError,
		})
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		await waitFor(() => expect(result.current.phase).toBe("permission_denied"))
		mockGeo.mockReturnValue(noGeo)
		act(() => result.current.acceptBrowserLocation(position(35)))
		await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1))
		expect(mutate.mock.calls[0]![0]).toMatchObject({ accuracyMeters: 35 })
	})

	it("flags that the permission recovery control also failed", async () => {
		const { result } = renderHook(() =>
			useUploadLocationPipeline({ active: true, vpnDetectionEnabled: false })
		)
		expect(result.current.recoveryFailed).toBe(false)
		act(() => result.current.markRecoveryFailed())
		expect(result.current.recoveryFailed).toBe(true)
	})
})

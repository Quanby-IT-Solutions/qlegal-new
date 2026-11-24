import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	clearUploadLocationVerification,
	getUploadLocationIsInPhilippines,
	hasFreshUploadLocationVerification,
	markUploadLocationVerified,
} from "@/features/document-review/lib/upload-location-cache"

import {
	UPLOAD_LOCATION_SLOW_HINT_MS,
	UPLOAD_LOCATION_SUCCESS_HOLD_MS,
	useUploadLocationGate,
} from "./use-upload-location-gate"
import type { UploadLocationPhase } from "./use-upload-location-pipeline"

const pipelineState = vi.hoisted(() => ({
	phase: "idle" as string,
	activeCalls: [] as boolean[],
	recoveryFailed: false,
	unsupported: false,
}))

vi.mock("./use-upload-location-pipeline", () => ({
	useUploadLocationPipeline: ({ active }: { active: boolean }) => {
		pipelineState.activeCalls.push(active)
		return {
			phase: active ? pipelineState.phase : "idle",
			isUnsupportedGeolocation: pipelineState.unsupported,
			recoveryFailed: pipelineState.recoveryFailed,
			vpnLaneEnabled: true,
			retry: vi.fn(),
			acceptBrowserLocation: vi.fn(),
			markRecoveryFailed: vi.fn(),
		}
	},
}))

function setPhase(phase: UploadLocationPhase) {
	pipelineState.phase = phase
}

describe("useUploadLocationGate", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		clearUploadLocationVerification()
		pipelineState.phase = "locating"
		pipelineState.activeCalls = []
		pipelineState.recoveryFailed = false
		pipelineState.unsupported = false
	})
	afterEach(() => vi.useRealTimers())

	it("holds the success state for 900 ms, then verifies and caches", () => {
		expect(UPLOAD_LOCATION_SUCCESS_HOLD_MS).toBe(900)
		const { result, rerender } = renderHook(() => useUploadLocationGate({ userId: "u1" }))
		expect(result.current.modalOpen).toBe(false)

		act(() => {
			expect(result.current.start()).toBe(false)
		})
		expect(result.current.modalOpen).toBe(true)
		expect(result.current.view.kind).toBe("verifying")
		expect(result.current.verified).toBe(false)

		setPhase("verified")
		rerender()
		expect(result.current.view.kind).toBe("success")
		expect(result.current.verified).toBe(false)
		expect(hasFreshUploadLocationVerification("u1")).toBe(true)

		act(() => void vi.advanceTimersByTime(899))
		expect(result.current.verified).toBe(false)
		act(() => void vi.advanceTimersByTime(1))
		expect(result.current.verified).toBe(true)
		expect(result.current.modalOpen).toBe(false)
		expect(result.current.verifiedEpoch).toBe(1)
	})

	it("a fresh cache hit skips the modal and the pipeline entirely", () => {
		markUploadLocationVerified("u1")
		const { result } = renderHook(() => useUploadLocationGate({ userId: "u1" }))
		act(() => {
			expect(result.current.start()).toBe(true)
		})
		expect(result.current.verified).toBe(true)
		expect(result.current.modalOpen).toBe(false)
		expect(pipelineState.activeCalls.every(active => active === false)).toBe(true)
	})

	it("never uses another user's cached success", () => {
		markUploadLocationVerified("someone-else")
		const { result } = renderHook(() => useUploadLocationGate({ userId: "u1" }))
		act(() => {
			expect(result.current.start()).toBe(false)
		})
		expect(result.current.modalOpen).toBe(true)
	})

	it("closing during the success hold cancels the hand-off but keeps the cache", () => {
		const { result, rerender } = renderHook(() => useUploadLocationGate({ userId: "u1" }))
		act(() => void result.current.start())
		setPhase("verified")
		rerender()
		expect(result.current.view.kind).toBe("success")
		act(() => result.current.cancel())
		act(() => void vi.advanceTimersByTime(5_000))
		expect(result.current.verified).toBe(false)
		expect(result.current.modalOpen).toBe(false)
		expect(hasFreshUploadLocationVerification("u1")).toBe(true)
	})

	it("closing while verifying aborts: a late success cannot verify", () => {
		const { result, rerender } = renderHook(() => useUploadLocationGate({ userId: "u1" }))
		act(() => void result.current.start())
		act(() => result.current.cancel())
		setPhase("verified")
		rerender()
		act(() => void vi.advanceTimersByTime(5_000))
		expect(result.current.verified).toBe(false)
		expect(result.current.modalOpen).toBe(false)
		expect(hasFreshUploadLocationVerification("u1")).toBe(false)
	})

	it("never caches a failure", () => {
		const { result, rerender } = renderHook(() => useUploadLocationGate({ userId: "u1" }))
		act(() => void result.current.start())
		for (const phase of ["outside_ph", "vpn", "timeout", "error", "permission_denied"] as const) {
			setPhase(phase)
			rerender()
			expect(result.current.verified).toBe(false)
		}
		expect(hasFreshUploadLocationVerification("u1")).toBe(false)
	})

	it("maps blocked phases to their views", () => {
		const { result, rerender } = renderHook(() => useUploadLocationGate({ userId: "u1" }))
		act(() => void result.current.start())
		const expected: Array<[UploadLocationPhase, string]> = [
			["outside_ph", "outside_ph"],
			["vpn", "vpn"],
			["permission_denied", "permission_denied"],
			["unavailable", "unavailable"],
			["timeout", "timeout"],
			["error", "error"],
		]
		for (const [phase, kind] of expected) {
			setPhase(phase)
			rerender()
			expect(result.current.view.kind).toBe(kind)
		}
	})

	it("shows the slow hint after 10 s of locating", () => {
		expect(UPLOAD_LOCATION_SLOW_HINT_MS).toBe(10_000)
		const { result } = renderHook(() => useUploadLocationGate({ userId: "u1" }))
		act(() => void result.current.start())
		expect(result.current.view).toMatchObject({ kind: "verifying", slow: false })
		act(() => void vi.advanceTimersByTime(10_000))
		expect(result.current.view).toMatchObject({ kind: "verifying", slow: true })
	})

	it("reverify clears the cache and opens the modal with the re-check headline state", () => {
		markUploadLocationVerified("u1")
		const { result } = renderHook(() => useUploadLocationGate({ userId: "u1" }))
		act(() => void result.current.start())
		expect(result.current.verified).toBe(true)
		act(() => result.current.reverify())
		expect(hasFreshUploadLocationVerification("u1")).toBe(false)
		expect(result.current.verified).toBe(false)
		expect(result.current.modalOpen).toBe(true)
		expect(result.current.view).toMatchObject({ kind: "verifying", reverify: true })
	})

	it("drops the verified state and the cache when the signed-in user changes", () => {
		markUploadLocationVerified("u1")
		const { result, rerender } = renderHook(({ userId }) => useUploadLocationGate({ userId }), {
			initialProps: { userId: "u1" },
		})
		act(() => void result.current.start())
		expect(result.current.verified).toBe(true)
		rerender({ userId: "u2" })
		expect(result.current.verified).toBe(false)
		expect(hasFreshUploadLocationVerification("u1")).toBe(false)
	})

	it("a late profile (no id, then an id) is initialization: a running check and the cache survive", () => {
		markUploadLocationVerified("u1")
		const { result, rerender } = renderHook(
			({ userId }: { userId: string | undefined }) => useUploadLocationGate({ userId }),
			{ initialProps: { userId: undefined as string | undefined } }
		)
		act(() => void result.current.start())
		expect(result.current.modalOpen).toBe(true)

		rerender({ userId: "u1" })
		expect(result.current.modalOpen).toBe(true)
		expect(hasFreshUploadLocationVerification("u1")).toBe(true)

		setPhase("verified")
		rerender({ userId: "u1" })
		expect(result.current.view.kind).toBe("success")
		act(() => void vi.advanceTimersByTime(UPLOAD_LOCATION_SUCCESS_HOLD_MS))
		expect(result.current.verified).toBe(true)
	})

	it("an id that changes to a different id still resets the gate", () => {
		markUploadLocationVerified("u1")
		const { result, rerender } = renderHook(
			({ userId }: { userId: string | undefined }) => useUploadLocationGate({ userId }),
			{ initialProps: { userId: "u1" as string | undefined } }
		)
		act(() => void result.current.start())
		expect(result.current.verified).toBe(true)
		rerender({ userId: undefined })
		expect(result.current.verified).toBe(false)
		expect(hasFreshUploadLocationVerification("u1")).toBe(false)
	})

	it("start is idempotent while the modal is open", () => {
		const { result } = renderHook(() => useUploadLocationGate({ userId: "u1" }))
		act(() => void result.current.start())
		act(() => void result.current.start())
		expect(result.current.modalOpen).toBe(true)
		expect(result.current.verifiedEpoch).toBe(0)
	})

	it("soft-continues outside PH for consultation and caches overseas pricing", () => {
		const { result, rerender } = renderHook(() =>
			useUploadLocationGate({ userId: "u1", softAllowOutsidePh: true })
		)
		act(() => void result.current.start())
		setPhase("outside_ph")
		rerender()
		expect(result.current.view).toMatchObject({ kind: "outside_ph", softContinue: true })
		act(() => result.current.continueOutsidePh())
		expect(result.current.view).toMatchObject({ kind: "success", outsidePh: true })
		expect(getUploadLocationIsInPhilippines("u1")).toBe(false)
		act(() => void vi.advanceTimersByTime(UPLOAD_LOCATION_SUCCESS_HOLD_MS))
		expect(result.current.verified).toBe(true)
	})
})

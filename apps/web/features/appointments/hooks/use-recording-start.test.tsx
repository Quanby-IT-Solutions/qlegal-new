import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { FINALIZING_MAX_ATTEMPTS, FINALIZING_RETRY_DELAY_MS } from "../lib/start-recording-retry"
import { useRecordingStart } from "./use-recording-start"

type Result = { recordingActive: boolean; reason?: string }
const started: Result = { recordingActive: true, reason: "started" }
const failed: Result = { recordingActive: false, reason: "failed" }
const finalizing: Result = { recordingActive: false, reason: "finalizing" }

/** Mirrors startRecordingAfterConnect: claim the slot, then start. */
async function onConnected(hook: {
	claim: () => boolean
	start: (r: string) => Promise<Result | null>
}) {
	if (!hook.claim()) return "skipped" as const
	return hook.start("room-1")
}

describe("useRecordingStart", () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	it("a reconnect after a failed start starts recording again", async () => {
		const startRecording = vi.fn<(roomId: string) => Promise<Result>>()
		startRecording.mockResolvedValueOnce(failed).mockResolvedValueOnce(started)
		const { result } = renderHook(() => useRecordingStart("apt-1", startRecording))

		let first: Awaited<ReturnType<typeof onConnected>> = null
		await act(async () => {
			first = await onConnected(result.current)
		})
		expect(first).toBe(failed)
		expect(startRecording).toHaveBeenCalledTimes(1)

		// The reconnect fires onConnected again: the slot must be free.
		let second: Awaited<ReturnType<typeof onConnected>> = null
		await act(async () => {
			second = await onConnected(result.current)
		})
		expect(second).toBe(started)
		expect(startRecording).toHaveBeenCalledTimes(2)
	})

	it("when the finalizing retries run out, a later reconnect can start again", async () => {
		const startRecording = vi.fn<(roomId: string) => Promise<Result>>()
		startRecording.mockResolvedValue(finalizing)
		const { result } = renderHook(() => useRecordingStart("apt-1", startRecording))

		let pending: Promise<unknown> = Promise.resolve()
		await act(async () => {
			pending = onConnected(result.current)
			await vi.advanceTimersByTimeAsync(FINALIZING_RETRY_DELAY_MS * (FINALIZING_MAX_ATTEMPTS + 1))
			await pending
		})
		expect(startRecording).toHaveBeenCalledTimes(FINALIZING_MAX_ATTEMPTS)

		startRecording.mockReset()
		startRecording.mockResolvedValue(started)
		await act(async () => {
			await onConnected(result.current)
		})
		expect(startRecording).toHaveBeenCalledTimes(1)
	})

	it("does not start a second recording while one is running or in flight", async () => {
		const startRecording = vi.fn<(roomId: string) => Promise<Result>>()
		startRecording.mockResolvedValue(started)
		const { result } = renderHook(() => useRecordingStart("apt-1", startRecording))

		await act(async () => {
			await onConnected(result.current)
		})
		let again: Awaited<ReturnType<typeof onConnected>> = null
		await act(async () => {
			again = await onConnected(result.current)
		})
		expect(again).toBe("skipped")
		expect(startRecording).toHaveBeenCalledTimes(1)
	})

	it("an attempt aborted by unmount does not give the slot back or keep a timer", async () => {
		const startRecording = vi.fn<(roomId: string) => Promise<Result>>()
		startRecording.mockResolvedValue(finalizing)
		const { result, unmount } = renderHook(() => useRecordingStart("apt-1", startRecording))

		let pending: Promise<unknown> = Promise.resolve()
		await act(async () => {
			pending = onConnected(result.current)
			await vi.advanceTimersByTimeAsync(0)
		})
		expect(vi.getTimerCount()).toBe(1)
		unmount()
		await expect(pending).resolves.toBeNull()
		expect(vi.getTimerCount()).toBe(0)
		expect(startRecording).toHaveBeenCalledTimes(1)
	})

	it("release() frees the slot after an error thrown outside start()", async () => {
		const startRecording = vi.fn<(roomId: string) => Promise<Result>>()
		const { result } = renderHook(() => useRecordingStart("apt-1", startRecording))
		expect(result.current.claim()).toBe(true)
		expect(result.current.claim()).toBe(false)
		result.current.release()
		expect(result.current.claim()).toBe(true)
	})
})

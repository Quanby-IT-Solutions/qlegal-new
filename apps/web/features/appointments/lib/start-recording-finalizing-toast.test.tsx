import * as React from "react"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { act, cleanup, render, renderHook } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useRecordingStart } from "../hooks/use-recording-start"
import {
	FINALIZING_MAX_ATTEMPTS,
	FINALIZING_RETRY_DELAY_MS,
	startRecordingWithFinalizingRetry,
} from "./start-recording-retry"

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }))

const finalizing = {
	recordingActive: false,
	reason: "finalizing",
	message: "still finishing",
	sessionRun: 1,
}

/**
 * The meeting page's start path, kept here so a fake-timer render can prove the toast policy
 * without mounting the whole meeting screen. It must stay in step with
 * `startRecordingAfterConnect` in appointment-meeting-content.tsx.
 */
function RecordingStartHarness({
	start,
}: {
	start: () => Promise<typeof finalizing & { recordingActive: boolean }>
}) {
	React.useEffect(() => {
		const retryAbort = new AbortController()
		void startRecordingWithFinalizingRetry(start, { signal: retryAbort.signal }).then(result => {
			if (result === null) return
			if (result.recordingActive) return
			const detail = result.message?.trim()
			toast.error(
				detail ? `Session recording did not start: ${detail}` : "Session recording did not start."
			)
		})
		return () => retryAbort.abort()
	}, [start])
	return null
}

describe("recording start finalizing toast", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.mocked(toast.error).mockClear()
	})
	afterEach(() => {
		cleanup()
		vi.useRealTimers()
	})

	it("shows no error toast while finalizing, then one toast after 5 tries", async () => {
		const start = vi.fn().mockResolvedValue(finalizing)
		render(<RecordingStartHarness start={start} />)

		await vi.advanceTimersByTimeAsync(0)
		expect(start).toHaveBeenCalledTimes(1)
		expect(toast.error).not.toHaveBeenCalled()

		await vi.advanceTimersByTimeAsync(FINALIZING_RETRY_DELAY_MS * (FINALIZING_MAX_ATTEMPTS - 1))
		expect(start).toHaveBeenCalledTimes(FINALIZING_MAX_ATTEMPTS)
		expect(toast.error).toHaveBeenCalledTimes(1)
		expect(toast.error).toHaveBeenCalledWith("Session recording did not start: still finishing")
		expect(vi.getTimerCount()).toBe(0)
	})

	it("unmounting mid-retry cancels the timer and does not toast or call again", async () => {
		const start = vi.fn().mockResolvedValue(finalizing)
		const view = render(<RecordingStartHarness start={start} />)
		await vi.advanceTimersByTimeAsync(0)
		expect(start).toHaveBeenCalledTimes(1)
		expect(vi.getTimerCount()).toBe(1)

		view.unmount()
		await vi.advanceTimersByTimeAsync(FINALIZING_RETRY_DELAY_MS * FINALIZING_MAX_ATTEMPTS)

		expect(start).toHaveBeenCalledTimes(1)
		expect(toast.error).not.toHaveBeenCalled()
		expect(vi.getTimerCount()).toBe(0)
	})

	it("the meeting page returns before any toast when the retry is aborted", () => {
		const source = readFileSync(
			path.join(
				path.dirname(fileURLToPath(import.meta.url)),
				"../components/appointment-meeting-content.tsx"
			),
			"utf8"
		)
		const start = source.indexOf("const result = await recordingStart.start(")
		const abortReturn = source.indexOf("if (result === null) return", start)
		const toast = source.indexOf("toast.error(", start)
		expect(start).toBeGreaterThan(-1)
		expect(abortReturn).toBeGreaterThan(start)
		expect(toast).toBeGreaterThan(abortReturn)
	})
	it("after the 5th finalizing try the slot is released, so a reconnect can start (and toast) again", async () => {
		const start = vi.fn().mockResolvedValue(finalizing)
		const { result } = renderHook(() => useRecordingStart("apt-1", start))
		expect(result.current.claim()).toBe(true)
		expect(result.current.claim()).toBe(false)

		let pending!: Promise<unknown>
		act(() => {
			pending = result.current.start("room-1")
		})
		await act(async () => {
			await vi.advanceTimersByTimeAsync(FINALIZING_RETRY_DELAY_MS * (FINALIZING_MAX_ATTEMPTS - 1))
			await pending
		})
		expect(start).toHaveBeenCalledTimes(FINALIZING_MAX_ATTEMPTS)
		expect(result.current.requestedRef.current).toBe(false)
		expect(result.current.claim()).toBe(true)
	})
})

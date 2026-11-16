import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	FINALIZING_MAX_ATTEMPTS,
	FINALIZING_RETRY_DELAY_MS,
	startRecordingWithFinalizingRetry,
} from "./start-recording-retry"

const finalizing = { recordingActive: false, reason: "finalizing", message: "still finishing" }
const started = { recordingActive: true, reason: "started" }
const failed = { recordingActive: false, reason: "failed", message: "boom" }

describe("startRecordingWithFinalizingRetry", () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	it("returns a normal answer straight away with no timer", async () => {
		const start = vi.fn().mockResolvedValue(started)
		await expect(startRecordingWithFinalizingRetry(start)).resolves.toBe(started)
		expect(start).toHaveBeenCalledTimes(1)
		expect(vi.getTimerCount()).toBe(0)
	})

	it("does not retry a real failure", async () => {
		const start = vi.fn().mockResolvedValue(failed)
		await expect(startRecordingWithFinalizingRetry(start)).resolves.toBe(failed)
		expect(start).toHaveBeenCalledTimes(1)
	})

	it("retries about every 3 seconds while finalizing, then succeeds", async () => {
		const start = vi
			.fn()
			.mockResolvedValueOnce(finalizing)
			.mockResolvedValueOnce(finalizing)
			.mockResolvedValueOnce(started)
		const promise = startRecordingWithFinalizingRetry(start)

		await vi.advanceTimersByTimeAsync(0)
		expect(start).toHaveBeenCalledTimes(1)
		await vi.advanceTimersByTimeAsync(FINALIZING_RETRY_DELAY_MS - 1)
		expect(start).toHaveBeenCalledTimes(1)
		await vi.advanceTimersByTimeAsync(1)
		expect(start).toHaveBeenCalledTimes(2)
		await vi.advanceTimersByTimeAsync(FINALIZING_RETRY_DELAY_MS)
		expect(start).toHaveBeenCalledTimes(3)

		await expect(promise).resolves.toBe(started)
	})

	it("gives up after 5 attempts and returns the last answer so the caller fails normally", async () => {
		const start = vi.fn().mockResolvedValue(finalizing)
		const promise = startRecordingWithFinalizingRetry(start)

		await vi.advanceTimersByTimeAsync(FINALIZING_RETRY_DELAY_MS * (FINALIZING_MAX_ATTEMPTS + 2))

		await expect(promise).resolves.toBe(finalizing)
		expect(start).toHaveBeenCalledTimes(5)
		expect(vi.getTimerCount()).toBe(0)
	})

	it("stops and clears its timer when aborted while waiting (unmount)", async () => {
		const start = vi.fn().mockResolvedValue(finalizing)
		const controller = new AbortController()
		const promise = startRecordingWithFinalizingRetry(start, { signal: controller.signal })

		await vi.advanceTimersByTimeAsync(0)
		expect(vi.getTimerCount()).toBe(1)
		controller.abort()

		await expect(promise).resolves.toBeNull()
		expect(vi.getTimerCount()).toBe(0)
		await vi.advanceTimersByTimeAsync(FINALIZING_RETRY_DELAY_MS * 3)
		expect(start).toHaveBeenCalledTimes(1)
	})

	it("returns null without acting on a request that settles after the abort", async () => {
		let resolveStart: (value: typeof started) => void = () => undefined
		const start = vi.fn(
			() =>
				new Promise<typeof started>(resolve => {
					resolveStart = resolve
				})
		)
		const controller = new AbortController()
		const promise = startRecordingWithFinalizingRetry(start, { signal: controller.signal })
		controller.abort()
		resolveStart(started)
		await expect(promise).resolves.toBeNull()
	})
})

"use client"

import * as React from "react"

import { startRecordingWithFinalizingRetry } from "../lib/start-recording-retry"

type StartResult = { recordingActive: boolean; reason?: string }

/** Answers after which a later connect or reconnect should try to start the recording again. */
const RETRYABLE_REASONS = new Set(["failed", "finalizing"])

/**
 * One server-recording start per connection, with the guard that decides whether a later
 * `onConnected` / reconnect may start again.
 *
 * - `claim()` takes the single start slot (false when one is already taken or recording runs).
 * - `start()` asks the server to record, riding out the transient `finalizing` answer. When the
 *   attempt ends with a `failed` answer, or `finalizing` retries running out, the slot is given
 *   back, so the next connect or reconnect can try again. A recording that did start keeps the
 *   slot, and so do the answers that no retry can change (`ended`, `finalized`, `not_configured`,
 *   `skipped`). An attempt aborted by unmount or `resetKey` change touches nothing: its result
 *   or error resolves to `null`.
 * - `release()` gives the slot back after an error thrown outside `start()`.
 * - The slot and any pending retry timer are reset when `resetKey` changes and on unmount.
 */
export function useRecordingStart<R extends StartResult>(
	resetKey: string,
	startRecording: (roomId: string) => Promise<R>
) {
	const requestedRef = React.useRef(false)
	const abortRef = React.useRef<AbortController | null>(null)
	const startRef = React.useRef(startRecording)
	React.useEffect(() => {
		startRef.current = startRecording
	})

	React.useEffect(() => {
		requestedRef.current = false
		return () => {
			abortRef.current?.abort()
			abortRef.current = null
		}
	}, [resetKey])

	const claim = React.useCallback(() => {
		if (requestedRef.current) return false
		requestedRef.current = true
		return true
	}, [])

	const release = React.useCallback(() => {
		requestedRef.current = false
	}, [])

	const start = React.useCallback(async (roomId: string): Promise<R | null> => {
		abortRef.current?.abort()
		const controller = new AbortController()
		abortRef.current = controller
		let result: R | null
		try {
			result = await startRecordingWithFinalizingRetry(() => startRef.current(roomId), {
				signal: controller.signal,
			})
		} catch (error) {
			// An attempt that was aborted (unmount, another appointment) is no longer ours to report:
			// the caller must neither release a slot that may belong to the new attempt nor toast.
			if (controller.signal.aborted) return null
			throw error
		}
		if (result === null || controller.signal.aborted) return null
		if (!result.recordingActive && result.reason && RETRYABLE_REASONS.has(result.reason)) {
			requestedRef.current = false
		}
		return result
	}, [])

	return { requestedRef, claim, release, start }
}

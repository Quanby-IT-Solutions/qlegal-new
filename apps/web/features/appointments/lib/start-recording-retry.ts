/** How long to wait before asking the server to start the recording again. */
export const FINALIZING_RETRY_DELAY_MS = 3000
/** Total tries (the first one included) before a "still finishing" answer is treated as a failure. */
export const FINALIZING_MAX_ATTEMPTS = 5

type StartResult = { recordingActive: boolean; reason?: string }

/**
 * Starts the server recording and retries while the server answers `finalizing` (the previous
 * recording part is still wrapping up, which is transient). Every other answer, including a
 * success, is returned straight away. After `maxAttempts` tries the last `finalizing` answer is
 * returned and the caller treats it as an ordinary failure.
 *
 * Resolves to `null` if `signal` aborts (unmount or a different appointment): the caller must then
 * touch no state and show nothing. The wait between tries is a timer that abort clears.
 */
export async function startRecordingWithFinalizingRetry<R extends StartResult>(
	start: () => Promise<R>,
	opts: { delayMs?: number; maxAttempts?: number; signal?: AbortSignal } = {}
): Promise<R | null> {
	const delayMs = opts.delayMs ?? FINALIZING_RETRY_DELAY_MS
	const maxAttempts = opts.maxAttempts ?? FINALIZING_MAX_ATTEMPTS
	const { signal } = opts

	for (let attempt = 1; ; attempt += 1) {
		if (signal?.aborted) return null
		const result = await start()
		if (signal?.aborted) return null
		if (result.reason !== "finalizing" || attempt >= maxAttempts) return result
		const waited = await new Promise<boolean>(resolve => {
			const timer = setTimeout(() => {
				signal?.removeEventListener("abort", onAbort)
				resolve(true)
			}, delayMs)
			function onAbort() {
				clearTimeout(timer)
				resolve(false)
			}
			signal?.addEventListener("abort", onAbort, { once: true })
		})
		if (!waited) return null
	}
}

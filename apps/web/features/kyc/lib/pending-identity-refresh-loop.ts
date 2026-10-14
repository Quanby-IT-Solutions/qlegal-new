export type PendingIdentityRefreshResult = "updated" | "unchanged" | "throttled" | "none"

export const PENDING_IDENTITY_REFRESH_INTERVAL_MS = 60_000
export const PENDING_IDENTITY_REFRESH_MAX_MS = 15 * 60_000
/**
 * After `updated`, promotion to verified runs in the background on the server (a short wait plus
 * the dedupe check and its retries, up to about a minute), so keep re-reading the profile for ~90s.
 */
export const PENDING_IDENTITY_REFETCH_DELAY_MS = 3_000
export const PENDING_IDENTITY_REFETCH_ATTEMPTS = 30

let activeLoop: symbol | null = null

export type PendingIdentityRefreshLoopOptions = {
	refresh: () => Promise<{ result: PendingIdentityRefreshResult }>
	refetch: () => unknown
	isVisible?: () => boolean
	now?: () => number
}

function documentVisible(): boolean {
	return typeof document === "undefined" || document.visibilityState === "visible"
}

/**
 * Ask the server to re-check a pending identity every 60s while the tab is visible, for up to
 * 15 minutes (re-armed when the tab becomes visible again). The server only reads results it
 * already stored from HyperVerge; the `identity:updated` push is the main update path. Only one
 * loop runs per page; returns `null` when another one already owns polling.
 */
export function startPendingIdentityRefreshLoop(
	opts: PendingIdentityRefreshLoopOptions
): (() => void) | null {
	if (activeLoop) return null
	const token = Symbol("pending-identity-refresh")
	activeLoop = token

	const isVisible = opts.isVisible ?? documentVisible
	const now = opts.now ?? Date.now
	let startedAt = now()
	let stopped = false
	let inFlight = false
	const refetchTimers = new Set<ReturnType<typeof setTimeout>>()

	const scheduleRefetches = () => {
		for (const timer of refetchTimers) clearTimeout(timer)
		refetchTimers.clear()
		for (let i = 1; i <= PENDING_IDENTITY_REFETCH_ATTEMPTS; i++) {
			const timer = setTimeout(() => {
				refetchTimers.delete(timer)
				if (!stopped) void opts.refetch()
			}, i * PENDING_IDENTITY_REFETCH_DELAY_MS)
			refetchTimers.add(timer)
		}
	}

	const tick = async () => {
		if (stopped || inFlight || !isVisible()) return
		if (now() - startedAt >= PENDING_IDENTITY_REFRESH_MAX_MS) return
		inFlight = true
		try {
			const { result } = await opts.refresh()
			if (stopped) return
			// Background work from an earlier refresh or webhook may have finished since the last read.
			void opts.refetch()
			if (result === "updated") scheduleRefetches()
		} catch {
			// Transient; the next tick retries at the normal interval.
		} finally {
			inFlight = false
		}
	}

	const onVisibilityChange = () => {
		if (!isVisible()) return
		if (now() - startedAt >= PENDING_IDENTITY_REFRESH_MAX_MS) startedAt = now()
		void tick()
	}

	const interval = setInterval(() => void tick(), PENDING_IDENTITY_REFRESH_INTERVAL_MS)
	if (typeof document !== "undefined") {
		document.addEventListener("visibilitychange", onVisibilityChange)
	}
	void tick()

	return () => {
		stopped = true
		clearInterval(interval)
		for (const timer of refetchTimers) clearTimeout(timer)
		refetchTimers.clear()
		if (typeof document !== "undefined") {
			document.removeEventListener("visibilitychange", onVisibilityChange)
		}
		if (activeLoop === token) activeLoop = null
	}
}

/** Test helper. */
export function resetPendingIdentityRefreshLoopForTests(): void {
	activeLoop = null
}

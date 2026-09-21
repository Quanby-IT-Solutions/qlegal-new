/**
 * In-process sliding-window budget for HyperVerge Results-family HTTP calls
 * (`/v1/output`, `/v1/link-kyc/results`). Keeps headroom under HV’s ~100 RPM.
 *
 * Single Nest process only — multi-replica deploys need a shared store later.
 */

const WINDOW_MS = 60_000

let timestamps: number[] = []

export class HypervergeResultsRateLimitedError extends Error {
	constructor(message = "HyperVerge Results API rate budget exhausted") {
		super(message)
		this.name = "HypervergeResultsRateLimitedError"
	}
}

function maxRpm(): number {
	const raw = process.env.HYPERVERGE_RESULTS_MAX_RPM
	const n = raw ? Number(raw) : 80
	if (!Number.isFinite(n) || n < 1) return 80
	return Math.floor(n)
}

function prune(now: number): void {
	timestamps = timestamps.filter(t => now - t < WINDOW_MS)
}

/** Returns true if `n` Results-family calls are allowed in the current window. */
export function tryAcquireHypervergeResultsCalls(n = 1): boolean {
	const count = Math.max(1, Math.floor(n))
	const now = Date.now()
	prune(now)
	const limit = maxRpm()
	if (timestamps.length + count > limit) return false
	for (let i = 0; i < count; i++) timestamps.push(now)
	return true
}

export function assertHypervergeResultsBudget(n = 1): void {
	if (!tryAcquireHypervergeResultsCalls(n)) {
		throw new HypervergeResultsRateLimitedError()
	}
}

/** Test helper — clear the window. */
export function resetHypervergeResultsRateLimitForTests(): void {
	timestamps = []
}

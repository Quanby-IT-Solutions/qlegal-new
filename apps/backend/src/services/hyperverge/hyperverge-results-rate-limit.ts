/**
 * Sliding-window budget for HyperVerge Results-family HTTP calls
 * (`/v1/output`, `/v1/link-kyc/results`). Keeps headroom under HV’s ~100 RPM.
 *
 * Nest registers a Redis-backed limiter so the budget is shared across replicas;
 * without one (tests, scripts) the in-process window below applies.
 */

export const HYPERVERGE_RESULTS_WINDOW_MS = 60_000
const WINDOW_MS = HYPERVERGE_RESULTS_WINDOW_MS

let timestamps: number[] = []

/** Returns true when one call is allowed; throws only when the shared store itself failed. */
export type HypervergeResultsSharedLimiter = (limit: number) => Promise<boolean>

let sharedLimiter: HypervergeResultsSharedLimiter | null = null

export function setHypervergeResultsSharedLimiter(
	limiter: HypervergeResultsSharedLimiter | null
): void {
	sharedLimiter = limiter
}

export class HypervergeResultsRateLimitedError extends Error {
	constructor(message = "HyperVerge Results API rate budget exhausted") {
		super(message)
		this.name = "HypervergeResultsRateLimitedError"
	}
}

export function hypervergeResultsMaxRpm(): number {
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
	const limit = hypervergeResultsMaxRpm()
	if (timestamps.length + count > limit) return false
	for (let i = 0; i < count; i++) timestamps.push(now)
	return true
}

export function assertHypervergeResultsBudget(n = 1): void {
	if (!tryAcquireHypervergeResultsCalls(n)) {
		throw new HypervergeResultsRateLimitedError()
	}
}

/** Reserve one Results call against the shared budget, or the in-process one without it. */
export async function acquireHypervergeResultsBudget(): Promise<void> {
	if (sharedLimiter) {
		let allowed: boolean | null = null
		try {
			allowed = await sharedLimiter(hypervergeResultsMaxRpm())
		} catch {
			allowed = null
		}
		if (allowed === true) return
		if (allowed === false) throw new HypervergeResultsRateLimitedError()
	}
	assertHypervergeResultsBudget(1)
}

/** Test helper — clear the window. */
export function resetHypervergeResultsRateLimitForTests(): void {
	timestamps = []
	sharedLimiter = null
}

/**
 * Per-transaction cooldown so complete and status polling cannot stampede Output/Logs.
 */

const lastAttemptAt = new Map<string, number>()

function cooldownMs(): number {
	const raw = process.env.HYPERVERGE_LIVENESS_OUTPUT_COOLDOWN_MS
	const n = raw ? Number(raw) : 5_000
	if (!Number.isFinite(n) || n < 0) return 5_000
	return Math.floor(n)
}

/** True when we may call getWorkflowOutput for this transactionId. */
export function shouldAttemptLivenessOutputFetch(transactionId: string, now = Date.now()): boolean {
	const tid = transactionId.trim()
	if (!tid) return false
	const last = lastAttemptAt.get(tid)
	if (last == null) return true
	return now - last >= cooldownMs()
}

export function recordLivenessOutputFetchAttempt(transactionId: string, now = Date.now()): void {
	const tid = transactionId.trim()
	if (!tid) return
	lastAttemptAt.set(tid, now)
	// Bound map size for long-lived processes
	if (lastAttemptAt.size > 5_000) {
		const cutoff = now - cooldownMs() * 2
		for (const [key, ts] of lastAttemptAt) {
			if (ts < cutoff) lastAttemptAt.delete(key)
		}
	}
}

/** Test helper. */
export function resetLivenessOutputCooldownForTests(): void {
	lastAttemptAt.clear()
}

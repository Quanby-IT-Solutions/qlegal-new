/**
 * HyperVerge Logs can lag the webhook; retries after the first read request fresh data.
 * Spaced out so one transaction never costs more than four Logs calls per caller.
 */
export const HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS = [0, 5000, 15000, 30000] as const

/** Wait after a webhook before the first Logs read so HyperVerge has finished writing results. */
export const HYPERVERGE_LOGS_AFTER_WEBHOOK_DELAY_MS = 5000

const DEFAULT_LOGS_REQUEST_TIMEOUT_MS = 30_000

/** Per-request timeout for Results-family calls (`/v1/output`, `/v1/link-kyc/results`). */
export function hypervergeLogsRequestTimeoutMs(): number {
	const raw = process.env.HYPERVERGE_LOGS_TIMEOUT_MS
	const n = raw ? Number(raw) : DEFAULT_LOGS_REQUEST_TIMEOUT_MS
	if (!Number.isFinite(n) || n < 1000) return DEFAULT_LOGS_REQUEST_TIMEOUT_MS
	return Math.floor(n)
}

export const sleepMs = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

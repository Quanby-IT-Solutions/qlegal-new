import type { MetricsService } from "./metrics.service"

let metricsService: MetricsService | undefined

export function bindLocationMetrics(service: MetricsService): void {
	metricsService = service
}

/**
 * Record a lobby location outcome when the metrics module is active.
 *
 * Module-level rather than injected because the callers include plain functions
 * in `sessions/lib` (the reputation clients) that are not Nest providers — same
 * shape as `withProviderMetrics`.
 */
export function recordLocationVerdict(args: {
	reason: string
	allowed: boolean
	errorCode?: string | null
}): void {
	metricsService?.observeLocationVerdict(args)
}

/**
 * Record an upload-gate outcome (separate from the lobby verdict counter so lobby VPN-rate
 * alerts are not diluted). `verify_*` events carry the location reason; `enforcement_rejected`
 * carries the caller (`create`, `enterprise_intake`).
 */
export function recordUploadLocationEvent(args: {
	event: "verify_allowed" | "verify_blocked" | "enforcement_rejected"
	reason: string
}): void {
	metricsService?.observeUploadLocationEvent(args)
}

/**
 * Record a weak IP-reputation signal that was deliberately not blocked.
 *
 * These are the signals that used to hard-block PH cellular users: ip-api's
 * `hosting` label on carrier NAT ranges, and a proxycheck listing against a
 * shared subscriber connection. Counting them means a provider reclassifying
 * address space shows up as a metric rather than as a support ticket.
 */
export function recordLocationAdvisorySignal(signal: string): void {
	metricsService?.observeLocationAdvisorySignal(signal)
}

/**
 * Time an IP-reputation lookup and record it under the shared provider metrics.
 *
 * `withProviderMetrics` infers failure from a thrown error, but both reputation
 * clients fail *open* — they swallow the error and return `checked: false` — so
 * that helper would record every rate-limited lookup as a success. Success is
 * therefore decided by a predicate on the result instead, which keeps
 * `qlegal_provider_calls_total` honest enough to alert on.
 */
export async function withReputationMetrics<T>(
	provider: string,
	operation: string,
	isSuccess: (result: T) => boolean,
	fn: () => Promise<T>
): Promise<T> {
	const started = process.hrtime.bigint()
	try {
		const result = await fn()
		metricsService?.observeProviderCall({
			provider,
			operation,
			success: isSuccess(result),
			durationSeconds: Number(process.hrtime.bigint() - started) / 1e9,
		})
		return result
	} catch (error) {
		metricsService?.observeProviderCall({
			provider,
			operation,
			success: false,
			durationSeconds: Number(process.hrtime.bigint() - started) / 1e9,
		})
		throw error
	}
}

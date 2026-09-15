import type { MetricsService } from "./metrics.service"

let metricsService: MetricsService | undefined

export function bindProviderMetrics(service: MetricsService): void {
	metricsService = service
}

/**
 * Times an outbound provider call and records Prometheus metrics when the metrics
 * module is active.
 */
export async function withProviderMetrics<T>(
	provider: string,
	operation: string,
	fn: () => Promise<T>
): Promise<T> {
	const started = process.hrtime.bigint()
	try {
		const result = await fn()
		metricsService?.observeProviderCall({
			provider,
			operation,
			success: true,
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

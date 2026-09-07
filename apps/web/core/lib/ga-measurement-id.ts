const GA_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]+$/

export const DEFAULT_GA_MEASUREMENT_ID = "G-FCG92SV27P"

/** Returns a GA4 measurement ID, or undefined when the value is missing/invalid. */
export function parseGaMeasurementId(value: string | null | undefined): string | undefined {
	const trimmed = value?.trim()
	if (!trimmed) return undefined
	return GA_MEASUREMENT_ID_PATTERN.test(trimmed) ? trimmed : undefined
}

const GA_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]+$/
const GOOGLE_ADS_CONVERSION_ID_PATTERN = /^AW-\d+$/

export const DEFAULT_GA_MEASUREMENT_ID = "G-XQEGCRZNQ2"

/** Returns a GA4 measurement ID, or undefined when the value is missing/invalid. */
export function parseGaMeasurementId(value: string | null | undefined): string | undefined {
	const trimmed = value?.trim()
	if (!trimmed) return undefined
	return GA_MEASUREMENT_ID_PATTERN.test(trimmed) ? trimmed : undefined
}

/** Returns a Google Ads conversion ID, or undefined when the value is missing/invalid. */
export function parseGoogleAdsConversionId(value: string | null | undefined): string | undefined {
	const trimmed = value?.trim()
	if (!trimmed) return undefined
	return GOOGLE_ADS_CONVERSION_ID_PATTERN.test(trimmed) ? trimmed : undefined
}

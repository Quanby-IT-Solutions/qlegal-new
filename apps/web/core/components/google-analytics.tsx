import { GoogleAnalyticsClient } from "@/core/components/google-analytics-client"
import { DEFAULT_GA_MEASUREMENT_ID, parseGaMeasurementId } from "@/core/lib/ga-measurement-id"

export function GoogleAnalytics({
	adsConversionId,
	measurementId,
}: {
	adsConversionId?: string
	measurementId?: string
} = {}) {
	const id = parseGaMeasurementId(measurementId ?? DEFAULT_GA_MEASUREMENT_ID)
	if (!id) return null
	return <GoogleAnalyticsClient measurementId={id} />
}

import { GoogleAnalyticsClient } from "@/core/components/google-analytics-client"
import {
	DEFAULT_GA_MEASUREMENT_ID,
	parseGaMeasurementId,
	parseGoogleAdsConversionId,
} from "@/core/lib/ga-measurement-id"

export function GoogleAnalytics({
	adsConversionId,
	measurementId,
}: {
	adsConversionId?: string
	measurementId?: string
} = {}) {
	const parsedAdsConversionId = parseGoogleAdsConversionId(adsConversionId)
	const parsedMeasurementId = parseGaMeasurementId(
		measurementId ?? (parsedAdsConversionId ? undefined : DEFAULT_GA_MEASUREMENT_ID)
	)
	if (!parsedMeasurementId && !parsedAdsConversionId) return null
	return (
		<GoogleAnalyticsClient
			adsConversionId={parsedAdsConversionId}
			measurementId={parsedMeasurementId}
		/>
	)
}

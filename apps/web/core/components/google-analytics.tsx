import { GoogleAnalyticsClient } from "@/core/components/google-analytics-client"
import { parseGaMeasurementId, parseGoogleAdsConversionId } from "@/core/lib/ga-measurement-id"

export function GoogleAnalytics({
	adsConversionId,
	measurementId,
}: {
	adsConversionId?: string
	measurementId?: string
} = {}) {
	const id = parseGaMeasurementId(measurementId)
	const adsId = parseGoogleAdsConversionId(adsConversionId)
	if (!id && !adsId) return null
	return <GoogleAnalyticsClient adsConversionId={adsId} measurementId={id} />
}

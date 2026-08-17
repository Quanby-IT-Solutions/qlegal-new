import { GoogleAnalyticsClient } from "@/core/components/google-analytics-client"
import { parseGaMeasurementId } from "@/core/lib/ga-measurement-id"

export function GoogleAnalytics({
	measurementId,
}: {
	measurementId?: string
} = {}) {
	const id = parseGaMeasurementId(measurementId)
	if (!id) return null
	return <GoogleAnalyticsClient measurementId={id} />
}


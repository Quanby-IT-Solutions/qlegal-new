"use client"

type LandingConversion =
	| "notarize_start"
	| "talk_to_sales_submit"
	| "business_sales_click"
	| "enp_application_click"

// eslint-disable-next-line no-restricted-properties
const GOOGLE_ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID?.trim()

const GOOGLE_ADS_LABELS: Partial<Record<LandingConversion, string | undefined>> = {
	// eslint-disable-next-line no-restricted-properties
	notarize_start: process.env.NEXT_PUBLIC_GOOGLE_ADS_NOTARIZE_START_LABEL?.trim(),
	// eslint-disable-next-line no-restricted-properties
	talk_to_sales_submit: process.env.NEXT_PUBLIC_GOOGLE_ADS_TALK_TO_SALES_LABEL?.trim(),
	// eslint-disable-next-line no-restricted-properties
	business_sales_click: process.env.NEXT_PUBLIC_GOOGLE_ADS_BUSINESS_SALES_LABEL?.trim(),
	// eslint-disable-next-line no-restricted-properties
	enp_application_click: process.env.NEXT_PUBLIC_GOOGLE_ADS_ENP_APPLICATION_LABEL?.trim(),
}

declare global {
	interface Window {
		gtag?: (...args: unknown[]) => void
	}
}

export function trackLandingConversion(action: LandingConversion) {
	if (typeof window === "undefined" || typeof window.gtag !== "function") return

	window.gtag("event", action)

	const label = GOOGLE_ADS_LABELS[action]
	if (!GOOGLE_ADS_ID || !label) return

	window.gtag("event", "conversion", {
		send_to: `${GOOGLE_ADS_ID}/${label}`,
	})
}

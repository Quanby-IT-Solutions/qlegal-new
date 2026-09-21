import type { Metadata } from "next"

import { AdsLandingStructuredData } from "@/features/home/components/ads-landing-structured-data"
import { SeoAdsLandingContent } from "@/features/home/seo-ads-landing-content"

export const metadata: Metadata = {
	title: "Electronic Notarization for Philippine Businesses",
	description:
		"Electronic notarization workflows for Philippine businesses. Manage identity checks, signing, records, compliance visibility, and enterprise rollout with QLegal.",
	alternates: { canonical: "/business-electronic-notarization" },
	openGraph: {
		type: "website",
		title: "Electronic Notarization for Philippine Businesses",
		description:
			"Give legal, finance, HR, real estate, and operations teams secure electronic notarization workflows through QLegal.",
		url: "/business-electronic-notarization",
	},
}

export default function BusinessElectronicNotarizationPage() {
	return (
		<>
			<AdsLandingStructuredData path="/business-electronic-notarization" />
			<SeoAdsLandingContent variant="business" />
		</>
	)
}

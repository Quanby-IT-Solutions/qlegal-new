import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { AdsLandingStructuredData } from "@/features/home/components/ads-landing-structured-data"
import { SeoAdsLandingContent } from "@/features/home/seo-ads-landing-content"

export const metadata: Metadata = {
	title: "Online Notarization Philippines",
	description: `Notarize documents online in the Philippines with ${brand.name}. Secure identity verification, IEN and REN workflows, signing, and sealed records.`,
	alternates: { canonical: "/online-notarization-philippines" },
	openGraph: {
		type: "website",
		title: "Online Notarization in the Philippines",
		description: `Start a secure electronic notarization workflow with identity verification, signing, and sealed records through ${brand.name}.`,
		url: "/online-notarization-philippines",
	},
}

export default function OnlineNotarizationPhilippinesPage() {
	return (
		<>
			<AdsLandingStructuredData path="/online-notarization-philippines" />
			<SeoAdsLandingContent variant="individual" />
		</>
	)
}

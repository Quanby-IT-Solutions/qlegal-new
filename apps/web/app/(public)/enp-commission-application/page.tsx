import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { EnpCommissionGuideContent } from "@/features/home/enp-commission-guide-content"

export const metadata: Metadata = {
	title: `How to Become a ${brand.shortName} ENP Partner`,
	description: `A guided process from ${brand.shortName} registration to Supreme Court ENP commissioning and account activation.`,
	alternates: { canonical: "/enp-commission-application" },
}

export default function EnpCommissionGuidePage() {
	return <EnpCommissionGuideContent />
}

import type { Metadata } from "next"

import { EnpCommissionGuideContent } from "@/features/home/enp-commission-guide-content"

export const metadata: Metadata = {
	title: "How to Become a NotarioPH ENP Partner",
	description:
		"A guided process from NotarioPH registration to Supreme Court ENP commissioning and account activation.",
	alternates: { canonical: "/enp-commission-application" },
}

export default function EnpCommissionGuidePage() {
	return <EnpCommissionGuideContent />
}

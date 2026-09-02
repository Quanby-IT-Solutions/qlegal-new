import type { Metadata } from "next"

import { EnpCommissionGuideContent } from "@/features/home/enp-commission-guide-content"

export const metadata: Metadata = {
	title: "How to Become an Electronic Notary Public in the Philippines",
	description:
		"Step-by-step guide for Philippine lawyers applying for an Electronic Notarial Commission, ENF Provider Certification, and QLegal ENP partner activation.",
	alternates: { canonical: "/enp-commission-application" },
	openGraph: {
		title: "How to Become an Electronic Notary Public in the Philippines | Quanby Legal",
		description:
			"Learn the ENP commissioning path for Philippine lawyers, including Supreme Court requirements, ENF Provider Certification, and QLegal partner activation.",
		url: "/enp-commission-application",
	},
}

export default function EnpCommissionGuidePage() {
	return <EnpCommissionGuideContent />
}

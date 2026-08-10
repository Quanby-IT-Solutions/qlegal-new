import type { Metadata } from "next"

import { EnpCommissionGuideContent } from "@/features/home/enp-commission-guide-content"

export const metadata: Metadata = {
	title: "Become an Electronic Notary Public (ENP)",
	description:
		"Apply for an Electronic Notarial Commission with the Supreme Court and enroll with QLegal to provide secure electronic notarization.",
	alternates: { canonical: "/enp-commission-application" },
}

export default function EnpCommissionGuidePage() {
	return <EnpCommissionGuideContent />
}

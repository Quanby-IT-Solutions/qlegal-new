import type { Metadata } from "next"

import { EnpPartnerNetworkContent } from "@/features/home/enp-partner-network-content"

export const metadata: Metadata = {
	title: "Join the QLegal ENP Partner Network",
	description:
		"Apply to join the QLegal ENP Partner Network as a commissioned Electronic Notary Public offering electronic notarization services in the Philippines.",
	alternates: { canonical: "/enp-partner-network" },
	openGraph: {
		title: "Join the QLegal ENP Partner Network | Quanby Legal",
		description:
			"Apply as a commissioned Electronic Notary Public partner and use QLegal's Supreme Court-accredited ENF workflows for electronic notarization.",
		url: "/enp-partner-network",
	},
}

export default function EnpPartnerNetworkPage() {
	return <EnpPartnerNetworkContent />
}

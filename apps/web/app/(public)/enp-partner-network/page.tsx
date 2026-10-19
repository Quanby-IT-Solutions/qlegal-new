import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { EnpPartnerNetworkContent } from "@/features/home/enp-partner-network-content"

export const metadata: Metadata = {
	title: `${brand.shortName} ENP Partner Network Application`,
	description: `Apply to join the ${brand.shortName} ENP Partner Network as a commissioned Electronic Notary Public partner.`,
	alternates: { canonical: "/enp-partner-network" },
}

export default function EnpPartnerNetworkPage() {
	return <EnpPartnerNetworkContent />
}

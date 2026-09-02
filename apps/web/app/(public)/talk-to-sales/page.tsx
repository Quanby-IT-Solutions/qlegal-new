import type { Metadata } from "next"

import { TalkToSalesContent } from "@/features/home/talk-to-sales-content"

export const metadata: Metadata = {
	title: "Enterprise Electronic Notarization for Businesses",
	description:
		"Talk to Quanby Legal about enterprise electronic notarization, ENP workflows, white-label portals, API integrations, demos, and pricing in the Philippines.",
	alternates: { canonical: "/talk-to-sales" },
	openGraph: {
		title: "Enterprise Electronic Notarization for Businesses | Quanby Legal",
		description:
			"Explore QLegal demos, pricing, white-label portals, API integrations, and compliant electronic notarization workflows for organizations.",
		url: "/talk-to-sales",
	},
}

export default function TalkToSalesPage() {
	return <TalkToSalesContent />
}

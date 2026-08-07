import type { Metadata } from "next"

import { TalkToSalesContent } from "@/features/home/talk-to-sales-content"

export const metadata: Metadata = {
	title: "Contact Sales",
	description:
		"Talk to Quanby Legal sales about enterprise notarization, demos, pricing, and integrations.",
	alternates: { canonical: "/talk-to-sales" },
}

export default function TalkToSalesPage() {
	return <TalkToSalesContent />
}

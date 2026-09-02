import type { Metadata } from "next"

import { OrderFormContent } from "@/features/home/order-form-content"

export const metadata: Metadata = {
	title: "Quanby Legal Business Partner Order Form",
	description:
		"Submit a Quanby Legal business partner order request for electronic notarization portals, white-label deployments, API integrations, and partnership terms.",
	alternates: { canonical: "/order-form" },
	openGraph: {
		title: "Quanby Legal Business Partner Order Form",
		description:
			"Request electronic notarization portals, white-label deployment, API integration, and partnership setup with Quanby Legal.",
		url: "/order-form",
	},
}

export default function OrderFormPage() {
	return <OrderFormContent />
}

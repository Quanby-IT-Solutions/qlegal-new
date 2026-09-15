import type { Metadata } from "next"

import { OrderFormContent } from "@/features/home/order-form-content"

export const metadata: Metadata = {
	title: "Order Form",
	description:
		"Submit a Quanby Legal business partner order form for white-label portals, API integrations, and partnership terms.",
	alternates: { canonical: "/order-form" },
}

export default function OrderFormPage() {
	return <OrderFormContent />
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminPartnerOrdersContent } from "@/features/admin/components/admin-partner-orders-content"

export const metadata: Metadata = {
	title: "Orders",
}

export default function SalesOrdersPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Orders"
				description="Review Quanby Legal Order Form submissions from partner clients."
			/>
			<AdminPartnerOrdersContent ordersBasePath="/sales/orders" />
		</div>
	)
}

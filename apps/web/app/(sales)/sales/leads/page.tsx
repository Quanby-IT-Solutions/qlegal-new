import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSalesLeadsContent } from "@/features/admin/components/admin-sales-leads-content"

export const metadata: Metadata = {
	title: "Sales Inquiries",
}

export default function SalesLeadsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Sales inquiries"
				description="Review and follow up on Talk to Sales submissions."
			/>
			<AdminSalesLeadsContent leadsBasePath="/sales/leads" />
		</div>
	)
}

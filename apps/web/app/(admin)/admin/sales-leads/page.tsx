import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminSalesLeadsContent } from "@/features/admin/components/admin-sales-leads-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Sales Inquiries",
}

export default async function AdminSalesLeadsPage() {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Sales inquiries"
				description="Review Talk to Sales submissions from the public contact form."
			/>
			<AdminSalesLeadsContent />
		</div>
	)
}

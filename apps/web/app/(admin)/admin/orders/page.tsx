import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminPartnerOrdersContent } from "@/features/admin/components/admin-partner-orders-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Orders",
}

export default async function AdminOrdersPage() {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Orders"
				description="Review Quanby Legal Order Form submissions from partner clients."
			/>
			<AdminPartnerOrdersContent />
		</div>
	)
}

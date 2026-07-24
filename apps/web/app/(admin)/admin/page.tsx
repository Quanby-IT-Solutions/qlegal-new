import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminFirmOverviewContent } from "@/features/admin/components/admin-firm-overview-content"
import { AdminOverviewContent } from "@/features/admin/components/admin-overview-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Admin",
}

export default async function AdminOverviewPage() {
	const profile = await loadDashboardProfile()
	const isGorriceta = profile?.role === "admin" || profile?.role === "sub_org_admin"

	if (isGorriceta) {
		return (
			<div className="space-y-6">
				<PageHeader
					title="Firm overview"
					description="Credits, ENPs, and secretaries for your organization."
				/>
				<AdminFirmOverviewContent />
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader title="Admin Overview" description="System-wide metrics and management tools." />
			<AdminOverviewContent />
		</div>
	)
}

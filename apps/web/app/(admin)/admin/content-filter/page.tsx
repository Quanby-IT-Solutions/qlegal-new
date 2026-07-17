import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminContentFilterContent } from "@/features/content-filter/components/admin-content-filter-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Message Filters",
}

export default async function AdminContentFilterPage() {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Message Filters"
				description="Manage blocked and masked terms for user-to-user messages."
			/>
			<AdminContentFilterContent />
		</div>
	)
}

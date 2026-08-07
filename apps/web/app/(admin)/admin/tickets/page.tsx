import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminTicketsContent } from "@/features/admin/components/admin-tickets-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Support Tickets",
}

export default async function AdminTicketsPage() {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Support tickets"
				description="Review, prioritize, and resolve support tickets submitted from the public form."
			/>
			<AdminTicketsContent />
		</div>
	)
}

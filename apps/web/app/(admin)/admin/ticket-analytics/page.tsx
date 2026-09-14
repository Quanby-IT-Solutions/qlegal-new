import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminTicketAnalyticsContent } from "@/features/admin/components/admin-ticket-analytics-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Ticket Analytics",
}

export default async function AdminTicketAnalyticsPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Ticket analytics"
				description="Monitor support demand, response performance, resolution time, and daily volume."
			/>
			<AdminTicketAnalyticsContent />
		</div>
	)
}

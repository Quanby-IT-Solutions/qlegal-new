import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminPostpaidReloadRequestsCard } from "@/features/admin/components/admin-postpaid-reload-requests-card"
import { AdminPostpaidStatementsContent } from "@/features/admin/components/admin-postpaid-statements-content"
import { AdminPostpaidWaiveRequestsCard } from "@/features/admin/components/admin-postpaid-waive-requests-card"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Postpaid statements",
}

export default async function AdminPostpaidStatementsPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Postpaid statements"
				description="Monthly ENP Qredit usage invoices. Approve reload or waive requests, void write-offs, record offline payments, or lift a suspension."
			/>
			<AdminPostpaidWaiveRequestsCard />
			<AdminPostpaidReloadRequestsCard />
			<AdminPostpaidStatementsContent />
		</div>
	)
}

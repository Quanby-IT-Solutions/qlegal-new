import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminPartnerOrdersContent } from "@/features/admin/components/admin-partner-orders-content"
import { isSalesOperator } from "@/features/auth/lib/operator-portal-roles"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Orders",
}

export default async function AdminOrdersPage() {
	const profile = await loadSessionBootstrap()
	if (!isSalesOperator(profile?.role)) {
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

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminPartnerOrdersContent } from "@/features/admin/components/admin-partner-orders-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { isSalesOperator } from "@/features/auth/lib/operator-portal-roles"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Orders",
}

export default async function AdminOrdersPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, isSalesOperator)
	if (denied) return denied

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

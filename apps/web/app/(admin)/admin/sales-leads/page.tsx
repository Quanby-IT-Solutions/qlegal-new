import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSalesLeadsContent } from "@/features/admin/components/admin-sales-leads-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { isSalesOperator } from "@/features/auth/lib/operator-portal-roles"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Sales Inquiries",
}

export default async function AdminSalesLeadsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, isSalesOperator)
	if (denied) return denied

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

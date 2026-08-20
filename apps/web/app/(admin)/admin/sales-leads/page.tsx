import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminSalesLeadsContent } from "@/features/admin/components/admin-sales-leads-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Sales Inquiries",
}

export default async function AdminSalesLeadsPage() {
	const profile = await loadSessionBootstrap()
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

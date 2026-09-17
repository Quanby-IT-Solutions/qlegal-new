import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminSalesLeadDetailContent } from "@/features/admin/components/admin-sales-lead-detail-content"
import { isSalesOperator } from "@/features/auth/lib/operator-portal-roles"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Sales Inquiry",
}

export default async function AdminSalesLeadDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const profile = await loadSessionBootstrap()
	if (!isSalesOperator(profile?.role)) {
		return <AdminForbidden />
	}

	const { id } = await params
	const leadId = Number(id)

	if (!Number.isInteger(leadId) || leadId <= 0) {
		return (
			<div className="space-y-6">
				<PageHeader title="Sales inquiry" description="Inquiry detail" />
				<p className="text-destructive text-sm">Invalid inquiry ID.</p>
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title={`Inquiry #${leadId}`}
				description="Review contact details, trial application, documents, and follow-up status."
			/>
			<AdminSalesLeadDetailContent leadId={leadId} />
		</div>
	)
}

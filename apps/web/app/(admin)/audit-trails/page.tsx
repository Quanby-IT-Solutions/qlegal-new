import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { NotarizedDocumentsContent } from "@/features/compliance-audit/components/notarized-documents-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Audit Trails",
}

export default async function AuditTrailsPage({
	searchParams,
}: {
	searchParams: Promise<{ enpUserId?: string; bookNo?: string }>
}) {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "admin" && profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	const params = await searchParams
	return (
		<div className="space-y-6">
			<PageHeader
				title="Audit Trails"
				description="Review DocOnChain transaction audit trails and integrated notarized document bundles."
			/>
			<NotarizedDocumentsContent
				title="Audit Trail Documents"
				initialEnpUserId={params.enpUserId}
				initialBookNo={params.bookNo}
				showAuditTrailActions
			/>
		</div>
	)
}

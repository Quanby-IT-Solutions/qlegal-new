import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { isSalesOperator } from "@/features/auth/lib/operator-portal-roles"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { EnterpriseApplicationDetailContent } from "@/features/enterprise-applications/components/enterprise-application-detail-content"

export const metadata: Metadata = {
	title: "Enterprise Application",
}

export default async function AdminEnterpriseApplicationDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const profile = await loadSessionBootstrap()
	if (!isSalesOperator(profile?.role)) {
		return <AdminForbidden />
	}

	const { id } = await params

	return (
		<div className="space-y-6">
			<PageHeader
				title="Enterprise application"
				description="Review the submitted enterprise application and attached documents."
			/>
			<EnterpriseApplicationDetailContent applicationId={id} backHref="/admin/sales-leads" />
		</div>
	)
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminSecretariesContent } from "@/features/admin/components/admin-secretaries-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Secretaries",
}

export default async function AdminSecretariesPage() {
	const profile = await loadDashboardProfile()
	if (
		profile?.role !== "admin" &&
		profile?.role !== "super_admin" &&
		profile?.role !== "sub_org_admin"
	) {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Secretaries"
				description="Create secretary accounts and manage assigned ENP access."
			/>
			<AdminSecretariesContent />
		</div>
	)
}

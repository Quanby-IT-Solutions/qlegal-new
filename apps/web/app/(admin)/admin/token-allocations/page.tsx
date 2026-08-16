import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminTokenAllocationsContent } from "@/features/admin/components/admin-token-allocations-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Token allocations",
}

export default async function AdminTokenAllocationsPage() {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Token allocations"
				description="Quote a PHP price for sub-organization token requests. Admins pay that amount, then receive tokens in their inventory."
			/>
			<AdminTokenAllocationsContent />
		</div>
	)
}

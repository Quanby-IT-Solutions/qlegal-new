import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminSubOrgTokensContent } from "@/features/admin/components/admin-sub-org-tokens-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Sub-org tokens",
}

export default async function AdminSubOrgTokensPage() {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "sub_org_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Sub-org tokens"
				description="Stock tokens for your organization, then grant them to member ENPs."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AdminSubOrgTokensContent />
			</Suspense>
		</div>
	)
}

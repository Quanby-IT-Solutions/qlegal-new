import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSubOrgTokensContent } from "@/features/admin/components/admin-sub-org-tokens-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Sub-org Qredits",
}

export default async function AdminSubOrgTokensPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "sub_org_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Sub-org Qredits"
				description="Pay firm postpaid Qredit bills, review ENP usage, and optionally restock prepaid inventory for grants."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AdminSubOrgTokensContent />
			</Suspense>
		</div>
	)
}

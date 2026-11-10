import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminQreditUsageContent } from "@/features/admin/components/admin-qredit-usage-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "ENP Qredit usage",
}

export default async function AdminQreditUsagePage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP Qredit usage"
				description="Track Qredit consumption across Electronic Notaries Public with period filters, overall totals, and per-ENP breakdowns."
			/>
			<AdminQreditUsageContent />
		</div>
	)
}

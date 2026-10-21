import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminDoconchainCreditUsageContent } from "@/features/admin/components/admin-doconchain-credit-usage-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "DocOnChain credits",
}

export default async function AdminDoconchainCreditsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="DocOnChain credit consumption"
				description="Each Document Vault project we create uses 1 DocOnChain document credit. This report counts those projects from our own records."
			/>
			<AdminDoconchainCreditUsageContent />
		</div>
	)
}

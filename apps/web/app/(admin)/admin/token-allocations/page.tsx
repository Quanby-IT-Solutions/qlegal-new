import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { PageHeader } from "@/core/components/page-header"
import { AdminNotarioPhTokensContent } from "@/features/admin/components/admin-notarioph-tokens-content"
import { AdminTokenAllocationsContent } from "@/features/admin/components/admin-token-allocations-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Token allocations",
}

export default async function AdminTokenAllocationsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Token allocations"
				description={`Credit firm inventories from the ${brand.name} pool after offline bank transfers. Request warehouse supply when the pool is low.`}
			/>
			<AdminNotarioPhTokensContent />
			<AdminTokenAllocationsContent />
		</div>
	)
}

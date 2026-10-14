import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { PageHeader } from "@/core/components/page-header"
import { AdminDoconchainParentOrgSyncContent } from "@/features/admin/components/admin-doconchain-parent-org-sync-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Document Vault Sync",
}

export default async function AdminDoconchainParentOrgPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Document Vault sync"
				description={`Super-admin backfill: auto-join ${brand.shortName} users into the configured Document Vault parent organization.`}
			/>
			<AdminDoconchainParentOrgSyncContent />
		</div>
	)
}

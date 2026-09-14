import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminDoconchainParentOrgSyncContent } from "@/features/admin/components/admin-doconchain-parent-org-sync-content"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Document Vault Sync",
}

export default async function AdminDoconchainParentOrgPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Document Vault sync"
				description="Super-admin backfill: auto-join QLegal users into the configured Document Vault parent organization."
			/>
			<AdminDoconchainParentOrgSyncContent />
		</div>
	)
}

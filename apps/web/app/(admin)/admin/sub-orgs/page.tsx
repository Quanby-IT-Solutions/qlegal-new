import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSubOrgsContent } from "@/features/admin/components/admin-sub-orgs-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "ENP Onboarding",
}

export default async function AdminSubOrgsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, ["admin", "super_admin"])
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP Onboarding"
				description="Manage firm sub-organizations, Document Vault provisioning, invite links, and ENP onboarding volume."
			/>
			<AdminSubOrgsContent />
		</div>
	)
}

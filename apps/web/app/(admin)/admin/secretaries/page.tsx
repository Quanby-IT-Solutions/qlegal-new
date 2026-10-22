import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSecretariesContent } from "@/features/admin/components/admin-secretaries-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Secretaries",
}

export default async function AdminSecretariesPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "sub_org_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Secretaries"
				description="Create secretary accounts for your sub-organization. They automatically cover all ENPs in your sub-organization."
			/>
			<AdminSecretariesContent />
		</div>
	)
}

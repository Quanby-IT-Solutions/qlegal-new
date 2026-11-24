import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminIntegrationApiKeysContent } from "@/features/admin/components/admin-integration-api-keys-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Integration API keys",
}

export default async function AdminIntegrationApiKeysPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, ["admin", "super_admin"])
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Integration API keys"
				description="Issue machine credentials for external systems that call the ENP integration APIs."
			/>
			<AdminIntegrationApiKeysContent />
		</div>
	)
}

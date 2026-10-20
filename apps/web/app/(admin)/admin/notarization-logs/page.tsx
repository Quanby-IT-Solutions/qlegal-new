import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminNotarizationLogsContent } from "@/features/admin/components/admin-notarization-logs-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Notarization logs",
}

export default async function AdminNotarizationLogsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Notarization logs"
				description="Notarial book entries for the Manila day, with volume, notary, and status breakdowns. Export the filtered list as CSV or PDF."
			/>
			<AdminNotarizationLogsContent />
		</div>
	)
}

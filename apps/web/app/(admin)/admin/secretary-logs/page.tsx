import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSecretaryLogsContent } from "@/features/admin/components/admin-secretary-logs-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Secretary logs",
}

export default async function AdminSecretaryLogsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "sub_org_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Secretary logs"
				description="Every action your secretaries take: uploads for clients, quotes, notarial book views, requests, schedules and more, with the date and time."
			/>
			<AdminSecretaryLogsContent />
		</div>
	)
}

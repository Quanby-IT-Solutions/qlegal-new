import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminConsultationLogsContent } from "@/features/admin/components/admin-consultation-logs-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Consultation logs",
}

export default async function AdminConsultationLogsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Consultation logs"
				description="Track consultation requests, lawyer assignments, and session progress. Click any row for detailed status."
			/>
			<AdminConsultationLogsContent />
		</div>
	)
}

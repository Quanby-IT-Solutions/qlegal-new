import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { AdminContentFilterContent } from "@/features/content-filter/components/admin-content-filter-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Message Filters",
}

export default async function AdminContentFilterPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Message Filters"
				description="Manage blocked and masked terms for user-to-user messages."
			/>
			<AdminContentFilterContent />
		</div>
	)
}

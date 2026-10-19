import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminLivekitUsageContent } from "@/features/admin/components/admin-livekit-usage-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Session usage",
}

export default async function AdminSessionUsagePage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Session infrastructure usage"
				description="LiveKit connection and egress costs attributed to ENP subscribers."
			/>
			<AdminLivekitUsageContent />
		</div>
	)
}

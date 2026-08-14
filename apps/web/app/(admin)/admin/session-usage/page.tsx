import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminLivekitUsageContent } from "@/features/admin/components/admin-livekit-usage-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Session usage",
}

export default async function AdminSessionUsagePage() {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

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

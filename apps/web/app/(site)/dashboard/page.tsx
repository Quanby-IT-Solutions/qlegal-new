import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { DashboardContent } from "@/features/dashboard/components/dashboard-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Dashboard",
}

export default async function DashboardPage() {
	const initialProfile = await loadDashboardProfile()

	return (
		<div className="space-y-8">
			<PageHeader
				title="Dashboard"
				description="Account overview, compliance status, and quick access to your work."
			/>
			<DashboardContent initialProfile={initialProfile} />
		</div>
	)
}

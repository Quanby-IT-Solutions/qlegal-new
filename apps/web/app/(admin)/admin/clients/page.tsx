import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminFirmClientsContent } from "@/features/admin/components/admin-firm-clients-content"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { canAccessFirmAdminPages } from "@/features/admin/lib/firm-admin-access"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Firm clients",
}

export default async function AdminFirmClientsPage() {
	const profile = await loadDashboardProfile()
	if (!canAccessFirmAdminPages(profile?.role)) {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Firm clients"
				description="Clients who joined this firm through a notary invite. Joined clients can only notarize with your firm’s notaries."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AdminFirmClientsContent />
			</Suspense>
		</div>
	)
}

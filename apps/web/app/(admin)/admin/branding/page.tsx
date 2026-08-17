import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminFirmBrandingContent } from "@/features/admin/components/admin-firm-branding-content"
import { canAccessFirmAdminPages } from "@/features/admin/lib/firm-admin-access"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Firm branding",
}

export default async function AdminFirmBrandingPage() {
	const profile = await loadDashboardProfile()
	if (!canAccessFirmAdminPages(profile?.role)) {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Firm branding"
				description="Set the colors and logo your firm’s admins, notaries, and invited clients see after they sign in."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AdminFirmBrandingContent />
			</Suspense>
		</div>
	)
}

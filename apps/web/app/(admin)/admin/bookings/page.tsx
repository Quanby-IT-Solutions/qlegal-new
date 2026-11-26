import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { canAccessFirmAdminPages } from "@/features/admin/lib/firm-admin-access"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { EnterpriseBookingsContent } from "@/features/enterprises/components/enterprise-bookings-content"

export const metadata: Metadata = {
	title: "Bookings",
}

export default async function AdminBookingsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, canAccessFirmAdminPages)
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader title="Bookings" />
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<EnterpriseBookingsContent />
			</Suspense>
		</div>
	)
}

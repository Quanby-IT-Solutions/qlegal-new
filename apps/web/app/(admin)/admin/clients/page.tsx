import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminFirmClientsContent } from "@/features/admin/components/admin-firm-clients-content"
import { canAccessFirmAdminPages } from "@/features/admin/lib/firm-admin-access"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Clients",
}

export default async function AdminFirmClientsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, canAccessFirmAdminPages)
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Clients"
				description="Invite clients by email, or share the join link and QR. A client can belong to only one enterprise."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AdminFirmClientsContent />
			</Suspense>
		</div>
	)
}

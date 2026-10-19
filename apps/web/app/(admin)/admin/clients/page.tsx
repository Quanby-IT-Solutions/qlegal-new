import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminFirmClientsContent } from "@/features/admin/components/admin-firm-clients-content"
import { canAccessFirmAdminPages } from "@/features/admin/lib/firm-admin-access"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Firm clients",
}

export default async function AdminFirmClientsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, canAccessFirmAdminPages)
	if (denied) return denied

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

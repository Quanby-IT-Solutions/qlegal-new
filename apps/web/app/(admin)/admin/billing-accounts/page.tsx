import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminBillingAccountsContent } from "@/features/admin/components/admin-billing-accounts-content"
import { canAccessFirmAdminPages } from "@/features/admin/lib/firm-admin-access"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Billing arrangements",
}

export default async function AdminBillingAccountsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, canAccessFirmAdminPages)
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Billing arrangements"
				description="Set company retainers for your firm. Member ENPs can use them on quotes but cannot change them."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AdminBillingAccountsContent />
			</Suspense>
		</div>
	)
}

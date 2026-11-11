import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminFirmBrandingContent } from "@/features/admin/components/admin-firm-branding-content"
import { canAccessFirmAdminPages } from "@/features/admin/lib/firm-admin-access"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Firm branding",
}

export default async function AdminFirmBrandingPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, canAccessFirmAdminPages)
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Firm branding"
				description="Set firm name, colors, logo, and client dashboard copy for onboarded firm accounts. Changes appear after members sign in."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AdminFirmBrandingContent />
			</Suspense>
		</div>
	)
}

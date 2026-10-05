import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { AdminIntakeContent } from "@/features/enterprise-intake/components/admin-intake-content"

export const metadata: Metadata = {
	title: "Enterprise intake",
}

export default async function AdminIntakePage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "sub_org_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Enterprise intake"
				description="Configure intake workflows, generate employee QR codes, and review buyer submissions."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AdminIntakeContent />
			</Suspense>
		</div>
	)
}

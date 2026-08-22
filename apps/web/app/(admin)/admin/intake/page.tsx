import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { AdminIntakeContent } from "@/features/enterprise-intake/components/admin-intake-content"

export const metadata: Metadata = {
	title: "Enterprise intake",
}

export default async function AdminIntakePage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "sub_org_admin") {
		return <AdminForbidden />
	}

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

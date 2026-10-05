import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminSubOrgTokensContent } from "@/features/admin/components/admin-sub-org-tokens-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Sub-org Qredits",
}

export default async function AdminSubOrgTokensPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "sub_org_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Sub-org Qredits"
				description="Grant inventory Qredits to member ENPs. Restock via Online Payment or bank transfer to Quanby."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AdminSubOrgTokensContent />
			</Suspense>
		</div>
	)
}

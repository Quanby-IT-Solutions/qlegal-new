import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminNotarioPhTokensContent } from "@/features/admin/components/admin-notarioph-tokens-content"
import { AdminTokenAllocationsContent } from "@/features/admin/components/admin-token-allocations-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Token allocations",
}

export default async function AdminTokenAllocationsPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Token allocations"
				description="Request tokens from the warehouse, then approve sub-organization requests from the NotarioPH inventory."
			/>
			<AdminNotarioPhTokensContent />
			<AdminTokenAllocationsContent />
		</div>
	)
}

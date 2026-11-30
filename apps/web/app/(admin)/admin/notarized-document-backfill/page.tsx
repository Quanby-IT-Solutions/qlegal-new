import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminNotarizedDocumentsContent } from "@/features/admin/components/admin-notarized-documents-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "DocOnChain Backfill",
}

export default async function AdminNotarizedDocumentBackfillPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="DocOnChain Backfill"
				description="Review DocOnChain sealed documents and backfill local archive + verification codes."
			/>
			<AdminNotarizedDocumentsContent />
		</div>
	)
}

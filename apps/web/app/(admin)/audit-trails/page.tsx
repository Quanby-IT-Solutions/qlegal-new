import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { NotarizedDocumentsContent } from "@/features/compliance-audit/components/notarized-documents-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Audit Trails",
}

export default async function AuditTrailsPage({
	searchParams,
}: {
	searchParams: Promise<{ enpUserId?: string; bookNo?: string }>
}) {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "admin" && profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	const params = await searchParams
	return (
		<div className="space-y-6">
			<PageHeader
				title="Audit Trails"
				description="Review Document Vault transaction audit trails and integrated notarized document bundles."
			/>
			<NotarizedDocumentsContent
				title="Audit Trail Documents"
				initialEnpUserId={params.enpUserId}
				initialBookNo={params.bookNo}
				showAuditTrailActions
			/>
		</div>
	)
}

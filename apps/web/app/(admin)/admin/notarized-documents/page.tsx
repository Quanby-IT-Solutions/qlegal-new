import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { NotarizedDocumentsList } from "@/features/notarized-revisions/components/notarized-documents-list"
import { documentRevisionsEnabled } from "@/features/notarized-revisions/lib/revisions-flag"

export const metadata: Metadata = {
	title: "Notarized Documents",
}

export default async function AdminNotarizedDocumentsPage() {
	if (!documentRevisionsEnabled()) notFound()
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Notarized Documents"
				description="Correct a sealed QSign document: signer details, seal position, or added text. Only Super Admins can issue a corrected copy."
			/>
			<NotarizedDocumentsList />
		</div>
	)
}

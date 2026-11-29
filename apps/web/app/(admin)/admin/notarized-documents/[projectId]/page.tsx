import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { NotarizedDocumentDetailView } from "@/features/notarized-revisions/components/notarized-document-detail"
import { documentRevisionsEnabled } from "@/features/notarized-revisions/lib/revisions-flag"

export const metadata: Metadata = {
	title: "Notarized document",
}

export default async function AdminNotarizedDocumentPage({
	params,
}: {
	params: Promise<{ projectId: string }>
}) {
	if (!documentRevisionsEnabled()) notFound()
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied
	const { projectId } = await params

	return <NotarizedDocumentDetailView projectId={decodeURIComponent(projectId)} />
}

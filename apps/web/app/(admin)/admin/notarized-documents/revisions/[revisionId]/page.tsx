import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { RevisionRedirect } from "@/features/notarized-revisions/components/revision-editor-launcher"
import { documentRevisionsEnabled } from "@/features/notarized-revisions/lib/revisions-flag"

export const metadata: Metadata = {
	title: "Correct notarized document",
}

export default async function AdminNotarizedRevisionPage({
	params,
}: {
	params: Promise<{ revisionId: string }>
}) {
	if (!documentRevisionsEnabled()) notFound()
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied
	const { revisionId } = await params

	return <RevisionRedirect revisionId={decodeURIComponent(revisionId)} />
}

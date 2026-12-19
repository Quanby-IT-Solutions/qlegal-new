import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { brand } from "@/core/brand/brand"
import { BatchDetailWorkspace } from "@/features/batch-notarization/components/batch-detail-workspace"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Batch Request",
	description: `Review, quote, sign, seal, and download enterprise notarization batches on ${brand.name}.`,
}

export default async function BatchDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	const bootstrap = await loadSessionBootstrap()
	if (!bootstrap?.user) {
		redirect(`/login?next=/batch-notarization/${encodeURIComponent(id)}`)
	}
	return <BatchDetailWorkspace requestId={id} userRole={bootstrap.profile?.role ?? "client"} />
}

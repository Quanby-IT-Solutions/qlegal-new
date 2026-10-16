import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { PostpaidUsageBreakdown } from "@/features/tokens/components/postpaid-usage-breakdown"

export const metadata: Metadata = {
	title: "Qredit usage",
}

/** ENP postpaid usage breakdown: current unbilled month or a past statement (`?statementId=`). */
export default async function PostpaidUsagePage({
	searchParams,
}: {
	searchParams: Promise<{ statementId?: string | string[] }>
}) {
	const [profile, params] = await Promise.all([loadSessionBootstrap(), searchParams])
	if (profile?.role !== "enp") {
		redirect("/dashboard")
	}
	const raw = Array.isArray(params.statementId) ? params.statementId[0] : params.statementId
	const statementId = raw?.trim() || null

	return (
		<div className="space-y-6">
			<PageHeader
				title="Qredit usage"
				description="Every charge billed to your postpaid statement, with subtotals by type."
			/>
			<PostpaidUsageBreakdown key={statementId ?? "current"} initialStatementId={statementId} />
		</div>
	)
}

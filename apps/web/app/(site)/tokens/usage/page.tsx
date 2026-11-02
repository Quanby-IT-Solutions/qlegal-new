import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { PostpaidUsageBreakdown } from "@/features/tokens/components/postpaid-usage-breakdown"

export const metadata: Metadata = {
	title: "Qredit usage",
}

/** ENP Qredit usage: current month, a past statement, or a free-only month (`?periodKey=`). */
export default async function PostpaidUsagePage({
	searchParams,
}: {
	searchParams: Promise<{ statementId?: string | string[]; periodKey?: string | string[] }>
}) {
	const [profile, params] = await Promise.all([loadSessionBootstrap(), searchParams])
	if (profile?.role !== "enp") {
		redirect("/dashboard")
	}
	const rawStatement = Array.isArray(params.statementId)
		? params.statementId[0]
		: params.statementId
	const rawPeriod = Array.isArray(params.periodKey) ? params.periodKey[0] : params.periodKey
	const statementId = rawStatement?.trim() || null
	const periodKey = !statementId ? rawPeriod?.trim() || null : null

	return (
		<div className="space-y-6">
			<PageHeader
				title="Qredit usage"
				description="Postpaid charges and free Qredit cover for this workspace, with subtotals by type."
			/>
			<PostpaidUsageBreakdown
				key={statementId ?? periodKey ?? "current"}
				initialStatementId={statementId}
				initialPeriodKey={periodKey}
			/>
		</div>
	)
}

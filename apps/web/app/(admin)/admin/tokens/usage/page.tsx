import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { PostpaidUsageBreakdown } from "@/features/tokens/components/postpaid-usage-breakdown"

export const metadata: Metadata = {
	title: "Firm Qredit usage",
}

/** Firm admin: postpaid usage for firm-workspace ENPs (and open firm statements). */
export default async function AdminFirmPostpaidUsagePage({
	searchParams,
}: {
	searchParams: Promise<{ statementId?: string | string[]; periodKey?: string | string[] }>
}) {
	const [profile, params] = await Promise.all([loadSessionBootstrap(), searchParams])
	const denied = denyUnlessBootstrapRole(profile, "sub_org_admin")
	if (denied) return denied

	const rawStatement = Array.isArray(params.statementId)
		? params.statementId[0]
		: params.statementId
	const rawPeriod = Array.isArray(params.periodKey) ? params.periodKey[0] : params.periodKey
	const statementId = rawStatement?.trim() || null
	const periodKey = !statementId ? rawPeriod?.trim() || null : null

	return (
		<div className="space-y-6">
			<PageHeader
				title="Firm Qredit usage"
				description="Firm-workspace postpaid charges across your ENPs, with subtotals by type."
			/>
			<PostpaidUsageBreakdown
				key={statementId ?? periodKey ?? "current"}
				initialStatementId={statementId}
				initialPeriodKey={periodKey}
			/>
		</div>
	)
}

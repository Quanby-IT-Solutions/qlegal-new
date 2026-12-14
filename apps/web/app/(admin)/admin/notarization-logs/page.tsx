import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminNotarizationLogsContent } from "@/features/admin/components/admin-notarization-logs-content"
import { parseNotarizationLogsSearchParams } from "@/features/admin/lib/notarization-logs-search-params"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Notarization logs",
}

export default async function AdminNotarizationLogsPage({
	searchParams,
}: {
	searchParams: Promise<{
		enpUserId?: string | string[]
		enpName?: string | string[]
		from?: string | string[]
		to?: string | string[]
		completionStatus?: string | string[]
	}>
}) {
	const [profile, params] = await Promise.all([loadSessionBootstrap(), searchParams])
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	const drillIn = parseNotarizationLogsSearchParams(params)

	return (
		<div className="space-y-6">
			<PageHeader
				title="Notarization logs"
				description="Notarial book entries for the Manila day, with volume, notary, and status breakdowns. Export the filtered list as CSV or PDF."
			/>
			<AdminNotarizationLogsContent
				initialEnpUserId={drillIn.enpUserId}
				initialEnpName={drillIn.enpName}
				initialFrom={drillIn.from}
				initialTo={drillIn.to}
				initialCompletionStatus={drillIn.completionStatus}
				initialPreset={drillIn.preset}
			/>
		</div>
	)
}

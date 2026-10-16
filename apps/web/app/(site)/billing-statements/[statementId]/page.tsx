import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { StatementDetailContent } from "@/features/client-billing/components/statement-detail-content"

export const metadata: Metadata = {
	title: "Statement of account",
}

/** Shared by the client (pay / download) and the ENP who issued it (review payments). */
export default async function BillingStatementDetailPage({
	params,
}: {
	params: Promise<{ statementId: string }>
}) {
	const [profile, { statementId }] = await Promise.all([loadSessionBootstrap(), params])
	const role = profile?.role
	if (role !== "client" && role !== "enp") {
		redirect("/dashboard")
	}

	return (
		<div className="space-y-6">
			<PageHeader title="Statement of account" />
			<StatementDetailContent statementId={statementId} viewer={role} />
		</div>
	)
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminPostpaidStatementsTabs } from "@/features/admin/components/admin-postpaid-statements-tabs"
import { parsePostpaidAdminTab } from "@/features/admin/lib/postpaid-admin-tabs"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Postpaid statements",
}

export default async function AdminPostpaidStatementsPage({
	searchParams,
}: {
	searchParams: Promise<{ tab?: string | string[] }>
}) {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}
	const { tab } = await searchParams

	return (
		<div className="space-y-6">
			<PageHeader
				title="Postpaid statements"
				description="Monthly ENP Qredit usage invoices. Approve reload or waive requests, void write-offs, record offline payments, or lift a suspension."
			/>
			<AdminPostpaidStatementsTabs initialTab={parsePostpaidAdminTab(tab)} />
		</div>
	)
}

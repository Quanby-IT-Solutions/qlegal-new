import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminPostpaidStatementsTabs } from "@/features/admin/components/admin-postpaid-statements-tabs"
import {
	OPERATIONS_ADMIN_POSTPAID_TABS,
	parsePostpaidAdminTab,
} from "@/features/admin/lib/postpaid-admin-tabs"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export async function generateMetadata(): Promise<Metadata> {
	const profile = await loadSessionBootstrap()
	return { title: profile?.role === "maxwell" ? "Waive Requests" : "Postpaid statements" }
}

/** Operations Admin: mark paid and waive decisions only (T-008 design §7). */
const OPERATIONS_ADMIN_STATEMENT_ACTIONS = {
	markPaid: true,
	void: false,
	setLimit: false,
	liftSuspension: false,
}

export default async function AdminPostpaidStatementsPage({
	searchParams,
}: {
	searchParams: Promise<{ tab?: string | string[] }>
}) {
	const profile = await loadSessionBootstrap()
	const isOperationsAdmin = profile?.role === "maxwell"
	if (profile?.role !== "super_admin" && !isOperationsAdmin) {
		return <AdminForbidden />
	}
	const { tab } = await searchParams

	if (isOperationsAdmin) {
		return (
			<div className="space-y-6">
				<PageHeader
					title="Waive Requests"
					description="Monthly ENP Qredit usage invoices. Decide waive requests and record offline payments."
				/>
				<AdminPostpaidStatementsTabs
					initialTab={parsePostpaidAdminTab(tab, OPERATIONS_ADMIN_POSTPAID_TABS)}
					tabs={OPERATIONS_ADMIN_POSTPAID_TABS}
					statementActions={OPERATIONS_ADMIN_STATEMENT_ACTIONS}
				/>
			</div>
		)
	}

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

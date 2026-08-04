import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminTokenTransactionsContent } from "@/features/admin/components/admin-token-transactions-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Token transactions",
}

export default async function AdminTokenTransactionsPage() {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Token transactions"
				description="Purchases, KYC, liveness, LiveKit, documents, and debt repayments across all wallets."
			/>
			<AdminTokenTransactionsContent />
		</div>
	)
}

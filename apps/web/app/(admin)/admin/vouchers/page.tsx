import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { AdminVouchersContent } from "@/features/vouchers/components/admin-vouchers-content"

export const metadata: Metadata = {
	title: "Qredit vouchers",
}

export default async function AdminVouchersPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Qredit vouchers"
				description="Generate single-use 6-character codes that ENPs and lawyers redeem for Qredits from their account menu."
			/>
			<AdminVouchersContent />
		</div>
	)
}

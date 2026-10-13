import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminQreditBankTransfersContent } from "@/features/admin/components/admin-qredit-bank-transfers-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Qredit bank transfers",
}

export default async function AdminQreditBankTransfersPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Qredit bank transfers"
				description="ENP Qredit purchases paid by bank transfer to Quanby. Check the receipt against Quanby's account, then confirm to add the Qredits or reject with a reason."
			/>
			<AdminQreditBankTransfersContent />
		</div>
	)
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminQreditUsageContent } from "@/features/admin/components/admin-qredit-usage-content"

export const metadata: Metadata = {
	title: "ENP Qredit usage",
}

export default function AccountingQreditUsagePage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP Qredit usage"
				description="Track Qredit consumption across Electronic Notaries Public with period filters, overall totals, and per-ENP breakdowns."
			/>
			<AdminQreditUsageContent />
		</div>
	)
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminPostpaidWaiveRequestsCard } from "@/features/admin/components/admin-postpaid-waive-requests-card"

export const metadata: Metadata = {
	title: "Waive requests",
}

export default function AccountingWaiveRequestsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Waive requests"
				description="Review ENP requests to waive open postpaid Qredit charges. Filter by status and the month a request was approved or rejected."
			/>
			<AdminPostpaidWaiveRequestsCard />
		</div>
	)
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminCancellationAnalyticsContent } from "@/features/admin/components/admin-cancellation-analytics-content"

export const metadata: Metadata = {
	title: "Cancellation Analysis",
}

export default function AdminCancellationAnalyticsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Cancellation Analysis"
				description="Why clients and ENPs cancel appointments — counts, trends, and recent cases."
			/>
			<AdminCancellationAnalyticsContent />
		</div>
	)
}

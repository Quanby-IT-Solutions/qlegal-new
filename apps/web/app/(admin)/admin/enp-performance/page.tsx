import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminEnpPerformanceContent } from "@/features/admin/components/admin-enp-performance-content"

export const metadata: Metadata = {
	title: "ENP Performance",
}

export default function AdminEnpPerformancePage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP Performance"
				description="Top 10 electronic notaries by completed notarizations — daily, weekly, monthly, or yearly (Asia/Manila)."
			/>
			<AdminEnpPerformanceContent />
		</div>
	)
}

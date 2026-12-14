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
			/>
			<AdminEnpPerformanceContent />
		</div>
	)
}

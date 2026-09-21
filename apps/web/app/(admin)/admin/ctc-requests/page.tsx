import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminCtcRequestsContent } from "@/features/admin/components/admin-ctc-requests-content"

export const metadata: Metadata = {
	title: "CTC Requests",
}

export default function AdminCtcRequestsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Certified true copy requests"
				description="Monitor all client and ENP certified true copy (CTC) requests across the system."
			/>
			<AdminCtcRequestsContent />
		</div>
	)
}

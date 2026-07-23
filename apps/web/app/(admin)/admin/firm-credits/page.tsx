import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminFirmCreditsContent } from "@/features/admin/components/admin-firm-credits-content"

export const metadata: Metadata = {
	title: "Platform credits",
}

export default function AdminFirmCreditsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Platform credits"
				description="Monitor enterprise appointment credits. Gorriceta pays the platform fee per completed appointment; clients pay the notarial fee."
			/>
			<AdminFirmCreditsContent />
		</div>
	)
}

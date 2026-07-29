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
				description="1 credit per finished REN/IEN appointment. Request a top-up → Quanby sets the price → pay → credits apply. Gorriceta covers the platform fee; clients pay the notarial fee."
			/>
			<AdminFirmCreditsContent />
		</div>
	)
}

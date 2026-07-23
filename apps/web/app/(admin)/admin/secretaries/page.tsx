import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSecretariesContent } from "@/features/admin/components/admin-secretaries-content"

export const metadata: Metadata = {
	title: "Secretaries",
}

export default function AdminSecretariesPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Secretaries"
				description="Create secretary accounts and manage ENP monitoring assignments."
			/>
			<AdminSecretariesContent />
		</div>
	)
}

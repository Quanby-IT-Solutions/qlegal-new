import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SecretaryReportsContent } from "@/features/secretary/components/secretary-reports-content"

export const metadata: Metadata = {
	title: "Secretary Reports",
}

export default function SecretaryReportsPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Reports" description="Summary rollups for assigned ENP work." />
			<SecretaryReportsContent />
		</div>
	)
}

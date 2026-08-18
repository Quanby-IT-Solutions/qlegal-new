import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SecretaryConsoleContent } from "@/features/secretary/components/secretary-console-content"

export const metadata: Metadata = {
	title: "Secretary Overview",
}

export default function SecretaryOverviewPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Overview" description="Assigned ENP activity and pending work." />
			<SecretaryConsoleContent />
		</div>
	)
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SessionsContent } from "@/features/sessions/components/sessions-content"

export const metadata: Metadata = {
	title: "Sessions",
}

export default function SessionsPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Sessions" description="View and manage your notarization sessions." />
			<SessionsContent />
		</div>
	)
}

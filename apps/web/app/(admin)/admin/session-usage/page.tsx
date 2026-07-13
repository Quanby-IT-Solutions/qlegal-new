import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminLivekitUsageContent } from "@/features/admin/components/admin-livekit-usage-content"

export const metadata: Metadata = {
	title: "Session usage",
}

export default function AdminSessionUsagePage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Session infrastructure usage"
				description="LiveKit connection and egress costs attributed to ENP subscribers."
			/>
			<AdminLivekitUsageContent />
		</div>
	)
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminContentFilterContent } from "@/features/content-filter/components/admin-content-filter-content"

export const metadata: Metadata = {
	title: "Message Filters",
}

export default function AdminContentFilterPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Message Filters"
				description="Manage blocked and masked terms for user-to-user messages."
			/>
			<AdminContentFilterContent />
		</div>
	)
}

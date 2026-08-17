import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSubOrgsContent } from "@/features/admin/components/admin-sub-orgs-content"

export const metadata: Metadata = {
	title: "Sub-Organizations",
}

export default function AdminSubOrgsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Sub-Organizations"
				description="Manage firm tenancy, DocOnChain setup, credentials, credits, and sync repair."
			/>
			<AdminSubOrgsContent />
		</div>
	)
}

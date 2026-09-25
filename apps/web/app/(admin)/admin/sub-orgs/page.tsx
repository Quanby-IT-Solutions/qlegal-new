import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSubOrgsContent } from "@/features/admin/components/admin-sub-orgs-content"

export const metadata: Metadata = {
	title: "ENP Onboarding",
}

export default function AdminSubOrgsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP Onboarding"
				description="Manage firm sub-organizations, Document Vault provisioning, invite links, and ENP onboarding volume."
			/>
			<AdminSubOrgsContent />
		</div>
	)
}

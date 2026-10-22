import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminEnterprisesContent } from "@/features/enterprises/components/admin-enterprises-content"

export const metadata: Metadata = {
	title: "Enterprise Management",
}

export default function AdminEnterprisesPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Enterprise Management"
				description="Create enterprises, nest sub-enterprises, invite admins, and assign electronic notaries."
			/>
			<AdminEnterprisesContent />
		</div>
	)
}

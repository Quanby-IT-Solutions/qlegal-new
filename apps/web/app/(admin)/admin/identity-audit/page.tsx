import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminIdentityAuditContent } from "@/features/admin/components/admin-identity-audit-content"

export const metadata: Metadata = {
	title: "KYC",
}

export default function AdminIdentityAuditPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="KYC"
				description="Review pending KYC cases. After approving or declining a case in HyperVerge, sync it here to update the user."
			/>
			<AdminIdentityAuditContent />
		</div>
	)
}

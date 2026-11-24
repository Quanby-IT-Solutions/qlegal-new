import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminLawyerVerificationsContent } from "@/features/lawyer-verification/components/admin-lawyer-verifications-content"

export const metadata: Metadata = {
	title: "Lawyer Verifications",
}

export default function AdminLawyerVerificationsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Lawyer verifications"
				description="Review IBP cards, MCLE certificates, and PTR receipts uploaded by lawyer applicants."
			/>
			<AdminLawyerVerificationsContent />
		</div>
	)
}

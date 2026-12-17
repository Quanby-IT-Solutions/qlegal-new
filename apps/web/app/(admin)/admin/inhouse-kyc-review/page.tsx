import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminInhouseKycReviewContent } from "@/features/admin/components/admin-inhouse-kyc-review-content"

export const metadata: Metadata = {
	title: "eKYC review",
}

export default function AdminInhouseKycReviewPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="eKYC review (in-house)"
				description="Cases Quanby's own eKYC sent to review. Approve or decline with a reason; each decision and any later correction is saved as a training example."
			/>
			<AdminInhouseKycReviewContent />
		</div>
	)
}

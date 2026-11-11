import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminGovernmentIdReviewsContent } from "@/features/admin/components/admin-government-id-reviews-content"

export const metadata: Metadata = {
	title: "ID expiry review",
}

export default function AdminGovernmentIdReviewsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="ID expiry review"
				description="Government IDs with no expiry date wait here before new notarization requests can continue. Approving one records why a dateless ID was accepted. Rejecting one asks the person to verify again. The original KYC record is kept."
			/>
			<AdminGovernmentIdReviewsContent />
		</div>
	)
}

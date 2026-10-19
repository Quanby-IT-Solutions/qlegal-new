import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminEnpCommissionCertificatesContent } from "@/features/enp-commission-certificate/components/admin-enp-commission-certificates-content"

export const metadata: Metadata = {
	title: "Commission Certificates",
}

export default function AdminCommissionCertificatesPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Commission certificates"
				description="Review commission status certificates uploaded by ENP applicants."
			/>
			<AdminEnpCommissionCertificatesContent />
		</div>
	)
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminEnpPartnerApplicationDetailContent } from "@/features/admin/components/admin-enp-partner-application-detail-content"

export const metadata: Metadata = {
	title: "ENP Partner Application",
}

export default async function SalesEnpPartnerApplicationDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	const applicationId = Number(id)

	if (!Number.isInteger(applicationId) || applicationId <= 0) {
		return (
			<div className="space-y-6">
				<PageHeader title="ENP Partner Application" description="Application detail" />
				<p className="text-destructive text-sm">Invalid application ID.</p>
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title={`ENP Application #${applicationId}`}
				description="Review application details and update review status."
			/>
			<AdminEnpPartnerApplicationDetailContent
				applicationId={applicationId}
				applicationsBasePath="/sales/enp-partner-applications"
			/>
		</div>
	)
}

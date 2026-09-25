import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { EnterpriseApplicationDetailContent } from "@/features/enterprise-applications/components/enterprise-application-detail-content"

export const metadata: Metadata = {
	title: "Enterprise Application",
}

export default async function SalesEnterpriseApplicationDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params

	return (
		<div className="space-y-6">
			<PageHeader
				title="Enterprise application"
				description="Review the submitted enterprise application and attached documents."
			/>
			<EnterpriseApplicationDetailContent applicationId={id} backHref="/sales/leads" />
		</div>
	)
}

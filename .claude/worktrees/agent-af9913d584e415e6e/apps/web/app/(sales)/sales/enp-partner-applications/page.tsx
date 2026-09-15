import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminEnpPartnerApplicationsContent } from "@/features/admin/components/admin-enp-partner-applications-content"

export const metadata: Metadata = {
	title: "ENP Partner Applications",
}

export default function SalesEnpPartnerApplicationsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP Partner Applications"
				description="Review ENP Partner Network applications submitted from the public form."
			/>
			<AdminEnpPartnerApplicationsContent applicationsBasePath="/sales/enp-partner-applications" />
		</div>
	)
}

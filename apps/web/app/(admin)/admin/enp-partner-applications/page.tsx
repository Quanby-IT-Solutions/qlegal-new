import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminEnpPartnerApplicationsContent } from "@/features/admin/components/admin-enp-partner-applications-content"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { isSalesOperator } from "@/features/auth/lib/operator-portal-roles"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "ENP Partner Applications",
}

export default async function AdminEnpPartnerApplicationsPage() {
	const profile = await loadSessionBootstrap()
	if (!isSalesOperator(profile?.role)) {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP Partner Applications"
				description="Review ENP Partner Network applications submitted from the public form."
			/>
			<AdminEnpPartnerApplicationsContent />
		</div>
	)
}

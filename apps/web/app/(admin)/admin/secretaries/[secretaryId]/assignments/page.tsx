import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminSecretaryAssignmentsContent } from "@/features/admin/components/admin-secretary-assignments-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Secretary Assignments",
}

export default async function AdminSecretaryAssignmentsPage({
	params,
}: {
	params: Promise<{ secretaryId: string }>
}) {
	const profile = await loadDashboardProfile()
	if (
		profile?.role !== "admin" &&
		profile?.role !== "super_admin" &&
		profile?.role !== "sub_org_admin"
	) {
		return <AdminForbidden />
	}

	const { secretaryId } = await params

	return (
		<div className="space-y-6">
			<PageHeader
				title="Secretary assignments"
				description="Assign or remove ENPs for this secretary account."
			/>
			<AdminSecretaryAssignmentsContent secretaryId={secretaryId} />
		</div>
	)
}

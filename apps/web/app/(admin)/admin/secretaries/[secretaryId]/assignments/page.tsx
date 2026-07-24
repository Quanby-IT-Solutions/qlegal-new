import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSecretaryAssignmentsContent } from "@/features/admin/components/admin-secretary-assignments-content"
import { requireAdminOrSuperAdmin } from "@/features/admin/lib/require-super-admin"

export const metadata: Metadata = {
	title: "Secretary ENP Assignments",
}

export default async function AdminSecretaryAssignmentsPage({
	params,
}: {
	params: Promise<{ secretaryId: string }>
}) {
	const { forbidden } = await requireAdminOrSuperAdmin()
	if (forbidden) return forbidden

	const { secretaryId } = await params

	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP Assignments"
				description="Select the ENPs this secretary can monitor from a searchable paginated table."
			/>
			<AdminSecretaryAssignmentsContent secretaryId={secretaryId} />
		</div>
	)
}

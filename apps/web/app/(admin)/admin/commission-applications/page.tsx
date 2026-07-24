import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminCommissionApplicationsContent } from "@/features/admin/components/admin-commission-applications-content"
import { requireSuperAdmin } from "@/features/admin/lib/require-super-admin"

export const metadata: Metadata = {
	title: "Commission Applications",
}

export default async function AdminCommissionApplicationsPage() {
	const { forbidden } = await requireSuperAdmin()
	if (forbidden) return forbidden

	return (
		<div className="space-y-6">
			<PageHeader
				title="Commission applications"
				description="Review electronic notarial commission packages submitted by ENPs."
			/>
			<AdminCommissionApplicationsContent />
		</div>
	)
}

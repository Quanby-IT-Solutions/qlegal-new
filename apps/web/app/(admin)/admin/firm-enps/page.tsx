import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminFirmEnpsContent } from "@/features/admin/components/admin-firm-enps-content"
import { requireAdminOrSuperAdmin } from "@/features/admin/lib/require-super-admin"

export const metadata: Metadata = {
	title: "Firm ENPs",
}

export default async function AdminFirmEnpsPage() {
	const { forbidden } = await requireAdminOrSuperAdmin()
	if (forbidden) return forbidden

	return (
		<div className="space-y-6">
			<PageHeader
				title="Firm ENPs"
				description="Add ENPs to the firm and monitor QLegal routing, DocOnChain membership, and platform-credit billing."
			/>
			<AdminFirmEnpsContent />
		</div>
	)
}

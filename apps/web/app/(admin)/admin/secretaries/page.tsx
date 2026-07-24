import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSecretariesContent } from "@/features/admin/components/admin-secretaries-content"
import { requireAdminOrSuperAdmin } from "@/features/admin/lib/require-super-admin"

export const metadata: Metadata = {
	title: "Secretaries",
}

export default async function AdminSecretariesPage() {
	const { forbidden } = await requireAdminOrSuperAdmin()
	if (forbidden) return forbidden

	return (
		<div className="space-y-6">
			<PageHeader
				title="Secretaries"
				description="Create secretary accounts and manage ENP monitoring assignments."
			/>
			<AdminSecretariesContent />
		</div>
	)
}

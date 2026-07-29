import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminSubOrgsContent } from "@/features/admin/components/admin-sub-orgs-content"
import { requireAdminOrSuperAdmin } from "@/features/admin/lib/require-super-admin"

export const metadata: Metadata = {
	title: "Firm members",
}

export default async function AdminSubOrgsPage() {
	const { profile, forbidden } = await requireAdminOrSuperAdmin()
	if (forbidden) return forbidden

	const isGorricetaAdmin = profile?.role === "admin"

	return (
		<div className="space-y-6">
			<PageHeader
				title={isGorricetaAdmin ? "Firm members" : "Sub-Organizations"}
				description={
					isGorricetaAdmin
						? "Add ENPs as DocOnChain members and manage firm DocOnChain API credentials. Firm create, credit transfers, and delete are managed by Super Admin."
						: "Manage affiliated organizations and their members."
				}
			/>
			<AdminSubOrgsContent />
		</div>
	)
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminUsersContent } from "@/features/admin/components/admin-users-content"
import { requireSuperAdmin } from "@/features/admin/lib/require-super-admin"

export const metadata: Metadata = {
	title: "Users",
}

export default async function AdminUsersPage() {
	const { forbidden } = await requireSuperAdmin()
	if (forbidden) return forbidden

	return (
		<div className="space-y-6">
			<PageHeader title="Users" description="Manage platform users and roles." />
			<AdminUsersContent />
		</div>
	)
}

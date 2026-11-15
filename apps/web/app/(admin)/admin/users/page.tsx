import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminUsersContent } from "@/features/admin/components/admin-users-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Users",
}

export default async function AdminUsersPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, ["admin", "super_admin"])
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader title="Users" description="Manage platform users and roles." />
			<AdminUsersContent />
		</div>
	)
}

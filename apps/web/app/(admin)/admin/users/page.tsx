import type { Metadata } from "next"

import { can } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { AdminUsersContent } from "@/features/admin/components/admin-users-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Users",
}

export default async function AdminUsersPage() {
	const profile = await loadSessionBootstrap()
	// T-008: capability guard (Admin, Super Admin and Operations Admin read Users & Roles).
	const denied = denyUnlessBootstrapRole(profile, role => can(role, "users.view"))
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader title="Users" description="Manage platform users and roles." />
			<AdminUsersContent />
		</div>
	)
}

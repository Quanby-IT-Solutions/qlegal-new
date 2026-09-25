import type { Metadata } from "next"

import { AdminTicketsContent } from "@/features/admin/components/admin-tickets-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Support Tickets",
}

export default async function AdminTicketsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return <AdminTicketsContent />
}

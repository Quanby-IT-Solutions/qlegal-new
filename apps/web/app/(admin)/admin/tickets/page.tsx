import type { Metadata } from "next"

import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminTicketsContent } from "@/features/admin/components/admin-tickets-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Support Tickets",
}

export default async function AdminTicketsPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return <AdminTicketsContent />
}

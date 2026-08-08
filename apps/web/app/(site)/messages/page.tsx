import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { isAdminRole } from "@/features/auth/lib/admin-role"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "Messages",
}

export default async function MessagesPage() {
	const profile = await loadDashboardProfile()
	if (isAdminRole(profile?.role)) {
		redirect("/admin/messages")
	}

	return <MessagesView />
}

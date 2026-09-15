import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { isAdminRole } from "@/features/auth/lib/admin-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "Messages",
}

export default async function MessagesPage() {
	const profile = await loadSessionBootstrap()
	if (isAdminRole(profile?.role)) {
		redirect("/admin/messages")
	}
	if (profile?.role === "sales") {
		redirect("/sales/messages")
	}

	return <MessagesView />
}

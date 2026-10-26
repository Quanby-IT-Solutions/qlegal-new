import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { isAdminRole } from "@/features/auth/lib/admin-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "QChat",
}

export default async function MessagesPage({
	searchParams,
}: {
	searchParams: Promise<{ with?: string | string[] }>
}) {
	const profile = await loadSessionBootstrap()
	const params = await searchParams
	const withId = typeof params.with === "string" ? params.with.trim() : ""
	const suffix = withId ? `?with=${encodeURIComponent(withId)}` : ""
	if (isAdminRole(profile?.role)) {
		redirect(`/admin/messages${suffix}`)
	}
	if (profile?.role === "sales") {
		redirect(`/sales/messages${suffix}`)
	}
	if (profile?.role === "accounting") {
		redirect(`/accounting/messages${suffix}`)
	}

	return <MessagesView />
}

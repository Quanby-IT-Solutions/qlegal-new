import { Suspense } from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { SettingsPageContent } from "@/features/settings/components/settings-page-content"

export const metadata: Metadata = {
	title: "Settings",
}

export default async function SettingsPage() {
	// T-008 §4A.2: site Settings stays closed to the Operations Admin; its security page is in admin.
	const profile = await loadSessionBootstrap()
	if (profile?.role === "maxwell") redirect("/admin/security")

	return (
		<div className="w-full max-w-full min-w-0 space-y-6 overflow-x-hidden">
			<PageHeader
				title="Settings"
				description="Manage your account, security, appearance, and notification preferences."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading settings…</p>}>
				<SettingsPageContent />
			</Suspense>
		</div>
	)
}

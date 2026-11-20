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
		<div className="flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col gap-6 overflow-hidden px-4 py-4 sm:px-5 lg:px-6">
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

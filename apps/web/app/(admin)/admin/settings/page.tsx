import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "Settings",
}

export default function AdminSettingsPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Settings" description="Configure platform settings and preferences." />
			<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
				Admin settings coming soon.
			</div>
		</div>
	)
}

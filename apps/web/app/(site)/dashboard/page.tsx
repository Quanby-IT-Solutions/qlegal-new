import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "Dashboard",
}

export default function DashboardPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Dashboard" description="Overview of your activity and recent documents." />
			<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
				Dashboard widgets coming soon.
			</div>
		</div>
	)
}

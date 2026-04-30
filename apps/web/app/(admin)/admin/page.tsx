import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "Admin",
}

export default function AdminOverviewPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Admin Overview" description="System-wide metrics and management tools." />
			<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
				Admin dashboard coming soon.
			</div>
		</div>
	)
}

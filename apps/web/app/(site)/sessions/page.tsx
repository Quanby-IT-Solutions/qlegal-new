import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "Sessions",
}

export default function SessionsPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Sessions" description="View your notarization session history." />
			<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
				Sessions coming soon.
			</div>
		</div>
	)
}

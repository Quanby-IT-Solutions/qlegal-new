import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "Messages",
}

export default function MessagesPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Messages" description="Communicate with clients, attorneys, and notaries." />
			<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
				Messages coming soon.
			</div>
		</div>
	)
}

import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { MessagesContent } from "@/features/messages/components/messages-content"

export const metadata: Metadata = {
	title: "Messages",
}

export default function MessagesPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Messages"
				description="Communicate with clients, attorneys, and notaries."
			/>
			<MessagesContent />
		</div>
	)
}

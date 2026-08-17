import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { MessagesContent } from "@/features/messages/components/messages-content"

export const metadata: Metadata = {
	title: "Secretary Messages",
}

export default function SecretaryMessagesPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Messages" description="Message clients connected to your assigned ENPs." />
			<MessagesContent />
		</div>
	)
}

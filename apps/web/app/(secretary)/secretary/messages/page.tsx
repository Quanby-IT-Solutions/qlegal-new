import type { Metadata } from "next"

import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "Secretary Messages",
}

export default function SecretaryMessagesPage() {
	return (
		<div className="min-h-[calc(100vh-6rem)] overflow-hidden rounded-xl border">
			<MessagesView />
		</div>
	)
}

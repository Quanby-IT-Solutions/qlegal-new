import type { Metadata } from "next"

import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "Secretary QChat",
}

export default function SecretaryMessagesPage() {
	return <MessagesView />
}

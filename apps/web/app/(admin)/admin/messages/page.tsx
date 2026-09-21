import type { Metadata } from "next"

import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "QChat",
}

export default function AdminMessagesPage() {
	return <MessagesView />
}

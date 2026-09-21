import type { Metadata } from "next"

import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "Sales QChat",
}

export default function SalesMessagesPage() {
	return <MessagesView />
}

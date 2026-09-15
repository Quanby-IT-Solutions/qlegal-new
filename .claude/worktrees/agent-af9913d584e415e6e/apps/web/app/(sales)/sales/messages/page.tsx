import type { Metadata } from "next"

import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "Sales Messages",
}

export default function SalesMessagesPage() {
	return <MessagesView />
}

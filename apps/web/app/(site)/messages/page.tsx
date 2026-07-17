import type { Metadata } from "next"

import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "Messages",
}

export default function MessagesPage() {
	return <MessagesView />
}

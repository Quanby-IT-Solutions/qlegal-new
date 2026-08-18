import type { Metadata } from "next"

import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "Secretary Messages",
}

export default function SecretaryMessagesPage() {
	return <MessagesView />
}

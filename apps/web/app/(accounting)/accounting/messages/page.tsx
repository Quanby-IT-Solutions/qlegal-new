import type { Metadata } from "next"

import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "Accounting QChat",
}

export default function AccountingMessagesPage() {
	return <MessagesView />
}

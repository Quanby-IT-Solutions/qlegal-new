import type { Metadata } from "next"

import { MessagesView } from "@/features/messages/components/messages-view"

export const metadata: Metadata = {
	title: "Warehouse QChat",
}

export default function WarehouseMessagesPage() {
	return <MessagesView />
}

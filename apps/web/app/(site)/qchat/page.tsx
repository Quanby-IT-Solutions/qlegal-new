import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { MessagesView } from "@/features/messages/components/messages-view"
import { messagesInboxPath } from "@/features/messages/lib/profile-chat-link"

export const metadata: Metadata = {
	title: "QChat",
}

export default async function MessagesPage({
	searchParams,
}: {
	searchParams: Promise<{ with?: string | string[]; conversation?: string | string[] }>
}) {
	const profile = await loadSessionBootstrap()
	const params = await searchParams
	const withId = typeof params.with === "string" ? params.with.trim() : ""
	const conversationId = typeof params.conversation === "string" ? params.conversation.trim() : ""
	// Keep ?conversation= (notification links) when staff are forwarded to their own inbox.
	const query = new URLSearchParams()
	if (withId) query.set("with", withId)
	if (conversationId) query.set("conversation", conversationId)
	const suffix = query.size > 0 ? `?${query.toString()}` : ""
	const inbox = messagesInboxPath(profile?.role)
	if (inbox !== "/qchat") {
		redirect(`${inbox}${suffix}`)
	}

	return <MessagesView />
}

"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"

import { authClient } from "@/services/better-auth/auth-client"
import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { getPeerName, type Conversation } from "@/features/messages/api/messages.hooks"
import {
	isChatDesktopNotificationsEnabled,
	notifyChatDesktop,
} from "@/features/messages/lib/chat-desktop-notifications"
import { notifyIncomingChatMessage } from "@/features/messages/lib/chat-notification-sound"
import { subscribeChatWebPush } from "@/features/messages/lib/chat-web-push"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

function unreadMap(list: Conversation[] | undefined): Map<string, number> {
	const map = new Map<string, number>()
	for (const conversation of list ?? []) {
		map.set(conversation.id, conversation.unreadCount ?? 0)
	}
	return map
}

/**
 * Sound and desktop pop-up for new QChat messages, on any signed-in page.
 *
 * - `dm:message` reaches only a conversation the user has open (joined via `join-dm`),
 *   and carries the sender, so own messages are skipped directly.
 * - `dm:conversation-updated` reaches every tab of each participant, including the sender,
 *   but has no sender. A message from someone else raises that conversation's unread count,
 *   so the listener compares unread counts before and after a fresh fetch.
 */
export function ChatNotificationSoundListener() {
	const queryClient = useQueryClient()
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id ?? ""

	// Closed-tab push follows whoever is signed in on this browser once pop-ups are on.
	React.useEffect(() => {
		if (!userId || !isChatDesktopNotificationsEnabled()) return
		void subscribeChatWebPush().catch(() => undefined)
	}, [userId])

	React.useEffect(() => {
		if (!userId) return
		let cancelled = false
		const key = api.message.listConversations.key()
		let unread: Map<string, number> | null = null
		let chain: Promise<void> = Promise.resolve()

		const fetchConversations = async (): Promise<Conversation[]> => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			const list = (await (orpcClient as any).message.listConversations()) as Conversation[]
			return Array.isArray(list) ? list : []
		}

		void fetchConversations()
			.then(list => {
				if (!cancelled && unread === null) unread = unreadMap(list)
			})
			.catch(() => undefined)

		const offMessage = subscribeQlegalEvent("dm:message", payload => {
			const conversationId =
				typeof payload?.conversationId === "string" ? payload.conversationId : null
			const senderUserId = typeof payload?.senderId === "string" ? payload.senderId : null
			notifyIncomingChatMessage({ conversationId, senderUserId, currentUserId: userId })
			if (conversationId) {
				void notifyChatDesktop({
					conversationId,
					senderUserId,
					senderName: typeof payload?.senderName === "string" ? payload.senderName : null,
					preview: typeof payload?.content === "string" ? payload.content : null,
					currentUserId: userId,
				})
			}
		})

		const offConversation = subscribeQlegalEvent("dm:conversation-updated", payload => {
			const conversationId = payload?.conversationId
			if (!conversationId) return
			// Serialised so two quick updates compare against each other's fresh counts.
			chain = chain.then(async () => {
				if (cancelled) return
				let list: Conversation[]
				try {
					list = await fetchConversations()
				} catch {
					return
				}
				if (cancelled) return
				const next = unreadMap(list)
				const before = unread
				unread = next
				// Keeps the tab badge current on pages without the QChat inbox.
				queryClient.setQueryData(key, list)
				if (before === null) return
				const conversation = list.find(item => item.id === conversationId)
				if (!conversation) return
				const increased = (next.get(conversationId) ?? 0) > (before.get(conversationId) ?? 0)
				if (!increased) return
				notifyIncomingChatMessage({ conversationId, currentUserId: userId })
				void notifyChatDesktop({
					conversationId,
					senderName: getPeerName(conversation, userId),
					preview: conversation.lastMessagePreview,
					currentUserId: userId,
				})
			})
		})

		const offRead = subscribeQlegalEvent("dm:read", () => {
			chain = chain.then(async () => {
				if (cancelled) return
				try {
					const list = await fetchConversations()
					if (!cancelled) unread = unreadMap(list)
				} catch {
					// Ignore; the next update re-syncs.
				}
			})
		})

		return () => {
			cancelled = true
			offMessage()
			offConversation()
			offRead()
		}
	}, [queryClient, userId])

	return null
}

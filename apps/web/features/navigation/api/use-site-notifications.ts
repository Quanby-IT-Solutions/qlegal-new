"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { formatDistanceToNowStrict } from "date-fns"

import type { Conversation, DocumentReviewRequest, SessionBootstrap } from "@repo/contracts"

import { authClient } from "@/services/better-auth/auth-client"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { isAdminRole } from "@/features/auth/lib/admin-role"
import { useSessionBootstrapQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { getPeerName, useConversationsQuery } from "@/features/messages/api/messages.hooks"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export type SiteNotificationUrgency = "critical" | "accent" | "info"

export type SiteNotificationItem = {
	id: string
	message: string
	time: string
	href: string
	urgency: SiteNotificationUrgency
	sortAt: number
}

function formatNotificationTime(iso: string | Date | null | undefined): string {
	if (!iso) return "Just now"
	try {
		const date = iso instanceof Date ? iso : new Date(iso)
		return formatDistanceToNowStrict(date, { addSuffix: true })
	} catch {
		return ""
	}
}

function toTimestamp(iso: string | Date | null | undefined): number {
	if (!iso) return 0
	const date = iso instanceof Date ? iso : new Date(iso)
	return date.getTime()
}

function buildDocumentReviewNotifications(
	requests: DocumentReviewRequest[]
): SiteNotificationItem[] {
	return requests
		.filter(request => request.status === "open" || request.status === "pending")
		.map(request => {
			const fileCount = request.files.length
			const docLabel = fileCount === 1 ? "1 document" : `${fileCount} documents`
			const sortAt = toTimestamp(request.createdAt)

			if (request.status === "open") {
				return {
					id: `review-open-${request.id}`,
					message: `${request.clientName} uploaded ${docLabel} (${request.title}) — available to claim`,
					time: formatNotificationTime(request.createdAt),
					href: "/appointments",
					urgency: "accent" as const,
					sortAt,
				}
			}

			return {
				id: `review-pending-${request.id}`,
				message: `${request.clientName} uploaded ${docLabel} (${request.title}) — awaiting your approval`,
				time: formatNotificationTime(request.createdAt),
				href: "/appointments",
				urgency: "critical" as const,
				sortAt,
			}
		})
}

function buildMessageNotifications(
	conversations: Conversation[],
	userId: string,
	messagesHref: string
): SiteNotificationItem[] {
	return conversations
		.filter(conversation => conversation.unreadCount > 0)
		.map(conversation => {
			const peer = getPeerName(conversation, userId)
			const count = conversation.unreadCount
			const preview = conversation.lastMessagePreview?.trim() ?? ""
			const hearingPreview =
				preview.startsWith("Commission summary hearing") ||
				preview.includes("virtual summary hearing")
			const message = hearingPreview
				? preview.length > 120
					? `${preview.slice(0, 117)}…`
					: preview
				: count === 1
					? `New message from ${peer}`
					: `${count} unread messages from ${peer}`
			return {
				id: `message-${conversation.id}`,
				message,
				time: formatNotificationTime(conversation.lastMessageAt),
				href: `${messagesHref}?conversation=${conversation.id}`,
				urgency: hearingPreview ? ("critical" as const) : ("info" as const),
				sortAt: conversation.lastMessageAt ? new Date(conversation.lastMessageAt).getTime() : 0,
			}
		})
}

export function useSiteNotifications() {
	const queryClient = useQueryClient()
	const profileQ = useSessionBootstrapQuery()
	const profile = profileQ.data as SessionBootstrap | undefined
	const isEnp = profile?.role === "enp"
	const messagesHref = isAdminRole(profile?.role) ? "/admin/messages" : "/messages"
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id ?? ""

	const reviewsQ = useDocumentReviewRequestsQuery()
	const conversationsQ = useConversationsQuery()

	React.useEffect(() => {
		const invalidateReviews = () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.list.key() })
		}
		const invalidateMessages = () => {
			void queryClient.invalidateQueries({ queryKey: api.message.listConversations.key() })
		}

		const offOpen = subscribeQlegalEvent("document-review:open", invalidateReviews)
		const offPending = subscribeQlegalEvent("document-review:pending", invalidateReviews)
		const offMessage = subscribeQlegalEvent("dm:message", invalidateMessages)
		const offConversation = subscribeQlegalEvent("dm:conversation-updated", invalidateMessages)
		const offRead = subscribeQlegalEvent("dm:read", invalidateMessages)
		const offHearingScheduled = subscribeQlegalEvent(
			"commission-hearing:scheduled",
			invalidateMessages
		)

		return () => {
			offOpen()
			offPending()
			offMessage()
			offConversation()
			offRead()
			offHearingScheduled()
		}
	}, [queryClient])

	const notifications = React.useMemo(() => {
		const reviewItems = isEnp ? buildDocumentReviewNotifications(reviewsQ.data ?? []) : []
		const messageItems = userId
			? buildMessageNotifications(
					(conversationsQ.data as Conversation[] | undefined) ?? [],
					userId,
					messagesHref
				)
			: []

		return [...reviewItems, ...messageItems].sort((a, b) => b.sortAt - a.sortAt)
	}, [reviewsQ.data, isEnp, conversationsQ.data, userId, messagesHref])

	return {
		notifications,
		isLoading: profileQ.isLoading || reviewsQ.isLoading || conversationsQ.isLoading,
	}
}

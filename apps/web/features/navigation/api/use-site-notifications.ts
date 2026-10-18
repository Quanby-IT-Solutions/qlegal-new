"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { formatDistanceToNowStrict } from "date-fns"
import { toast } from "sonner"

import type {
	Appointment,
	Conversation,
	DocumentReviewRequest,
	SessionBootstrap,
} from "@repo/contracts"

import { authClient } from "@/services/better-auth/auth-client"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	selectAppointmentList,
	useAppointmentsQuery,
} from "@/features/appointments/api/appointments.hooks"
import { isAdminRole } from "@/features/auth/lib/admin-role"
import { useSessionBootstrapQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { getPeerName, useConversationsQuery } from "@/features/messages/api/messages.hooks"

import {
	newlyPaidAppointments,
	paymentNotificationMessage,
	recentPaymentAppointments,
} from "../lib/payment-notifications"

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

const VERSION_NOTIFICATION_WINDOW_MS = 24 * 60 * 60 * 1000

/** The other party's newest upload of a document, for a day after they made it. */
function buildVersionNotifications(
	requests: DocumentReviewRequest[],
	userId: string
): SiteNotificationItem[] {
	const items: SiteNotificationItem[] = []
	for (const request of requests) {
		if (request.status !== "approved") continue
		const viewerRole = request.enpId === userId ? "enp" : "client"
		for (const file of request.files) {
			const latest = file.versions?.[0]
			if (!latest || latest.version < 2 || latest.uploadedByRole === viewerRole) continue
			const sortAt = toTimestamp(latest.createdAt)
			if (Date.now() - sortAt > VERSION_NOTIFICATION_WINDOW_MS) continue
			const name = (latest.displayName ?? file.displayName ?? "document").replace(
				/_v\d+(\.\w+)?$/i,
				""
			)
			items.push({
				id: `review-version-${request.id}-${latest.fileObjectId}`,
				message: `${latest.uploadedByRole === "enp" ? "ENP" : "Client"} uploaded a new version of ${name} - Version ${latest.version}`,
				time: formatNotificationTime(latest.createdAt),
				href: `/upload-document/${request.id}`,
				urgency: "accent",
				sortAt,
			})
		}
	}
	return items
}

/** Where a paid booking opens: the Transactions calendar, which is where paid work lives. */
const TRANSACTIONS_HREF = "/book-appointments"

function buildPaymentNotifications(
	appointments: Appointment[],
	userId: string
): SiteNotificationItem[] {
	return recentPaymentAppointments(appointments, userId).map(appointment => ({
		id: `payment-${appointment.id}`,
		message: paymentNotificationMessage(appointment),
		time: formatNotificationTime(appointment.confirmedAt),
		href: TRANSACTIONS_HREF,
		urgency: "accent" as const,
		sortAt: toTimestamp(appointment.confirmedAt),
	}))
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
	const router = useRouter()
	const queryClient = useQueryClient()
	const profileQ = useSessionBootstrapQuery()
	const profile = profileQ.data as SessionBootstrap | undefined
	const isEnp = profile?.role === "enp"
	const messagesHref = isAdminRole(profile?.role) ? "/admin/messages" : "/messages"
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id ?? ""

	const reviewsQ = useDocumentReviewRequestsQuery()
	const conversationsQ = useConversationsQuery()
	// The notary's own bookings: same query as the Sessions list and Transactions, so the
	// cache is shared and a payment refreshes all three at once.
	const appointmentsQ = useAppointmentsQuery({ page: 1, limit: 100 })
	const appointments = React.useMemo(
		() => (isEnp ? (selectAppointmentList(appointmentsQ.data)?.items ?? []) : []),
		[appointmentsQ.data, isEnp]
	)

	React.useEffect(() => {
		const invalidateReviews = () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.list.key() })
		}
		const invalidateMessages = () => {
			void queryClient.invalidateQueries({ queryKey: api.message.listConversations.key() })
		}

		const invalidateAppointments = () => {
			void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
		}

		const offOpen = subscribeQlegalEvent("document-review:open", invalidateReviews)
		const offReviewUpdated = subscribeQlegalEvent("document-review:updated", invalidateReviews)
		const offAppointmentUpdated = subscribeQlegalEvent(
			"appointments:updated",
			invalidateAppointments
		)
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
			offReviewUpdated()
			offAppointmentUpdated()
			offPending()
			offMessage()
			offConversation()
			offRead()
			offHearingScheduled()
		}
	}, [queryClient])

	// Toast the moment a client pays: compare each read of the list with the one before, so
	// it fires on the WebSocket push and, without a socket, on the next poll.
	const priorStatusRef = React.useRef<Map<string, Appointment["status"]> | null>(null)
	React.useEffect(() => {
		if (!isEnp || !userId || appointmentsQ.isLoading) return
		const prior = priorStatusRef.current
		priorStatusRef.current = new Map(appointments.map(a => [a.id, a.status]))
		if (!prior) return

		for (const appointment of newlyPaidAppointments(appointments, prior, userId)) {
			toast.success(paymentNotificationMessage(appointment), {
				id: `payment-${appointment.id}`,
				duration: 10_000,
				action: {
					label: "View",
					onClick: () => router.push(TRANSACTIONS_HREF as Route),
				},
			})
		}
	}, [appointments, appointmentsQ.isLoading, isEnp, router, userId])

	const notifications = React.useMemo(() => {
		const reviewItems = isEnp ? buildDocumentReviewNotifications(reviewsQ.data ?? []) : []
		const versionItems = userId ? buildVersionNotifications(reviewsQ.data ?? [], userId) : []
		const paymentItems = isEnp && userId ? buildPaymentNotifications(appointments, userId) : []
		const messageItems = userId
			? buildMessageNotifications(
					(conversationsQ.data as Conversation[] | undefined) ?? [],
					userId,
					messagesHref
				)
			: []

		return [...reviewItems, ...versionItems, ...paymentItems, ...messageItems].sort(
			(a, b) => b.sortAt - a.sortAt
		)
	}, [reviewsQ.data, isEnp, appointments, conversationsQ.data, userId, messagesHref])

	return {
		notifications,
		isLoading: profileQ.isLoading || reviewsQ.isLoading || conversationsQ.isLoading,
	}
}

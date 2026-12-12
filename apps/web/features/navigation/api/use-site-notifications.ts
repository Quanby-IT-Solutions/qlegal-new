"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { formatDistanceToNowStrict } from "date-fns"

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
import { useGuestInviteSigningStates } from "@/features/appointments/components/ien-guest-session-status-card"
import { isAdminRole } from "@/features/auth/lib/admin-role"
import { useSessionBootstrapQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { getPeerName, useConversationsQuery } from "@/features/messages/api/messages.hooks"
import {
	useEnpNotarialRequestsQuery,
	useMyNotarialRequestsQuery,
} from "@/features/notarial-requests/api/notarial-requests.hooks"

import { buildGuestInviteNotifications } from "../lib/guest-invite-notifications"
import { buildNotarialRequestNotifications } from "../lib/notarial-request-notifications"
import { paymentNotificationText, recentPaymentAppointments } from "../lib/payment-notifications"
import { buildQuoteNotifications } from "../lib/quote-notifications"
import { isEnpPortalRole } from "../lib/site-role-from-profile"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export type SiteNotificationUrgency = "critical" | "accent" | "info"

export type SiteNotificationKind = "payment" | "upload" | "message" | "invite" | "quote" | "request"

export type SiteNotificationItem = {
	id: string
	kind: SiteNotificationKind
	/** Short headline: what happened. */
	title: string
	/** Who and what it is about. */
	body: string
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
					kind: "upload" as const,
					title: "New upload to claim",
					body: `${request.clientName} · ${request.title} · ${docLabel}`,
					time: formatNotificationTime(request.createdAt),
					href: "/appointments",
					urgency: "accent" as const,
					sortAt,
				}
			}

			return {
				id: `review-pending-${request.id}`,
				kind: "upload" as const,
				title: "Waiting for your approval",
				body: `${request.clientName} · ${request.title} · ${docLabel}`,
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
				kind: "upload",
				title: `New version of ${name}`,
				body: `${latest.uploadedByRole === "enp" ? "ENP" : "Client"} uploaded version ${latest.version} · ${request.title}`,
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
const TRANSACTIONS_HREF = "/transactions"

function buildPaymentNotifications(
	appointments: Appointment[],
	userId: string
): SiteNotificationItem[] {
	return recentPaymentAppointments(appointments, userId).map(appointment => ({
		id: `payment-${appointment.id}`,
		kind: "payment" as const,
		...paymentNotificationText(appointment),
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
			const title = hearingPreview
				? "Commission hearing"
				: count === 1
					? `New message from ${peer}`
					: `${count} new messages from ${peer}`
			const body = preview.length > 140 ? `${preview.slice(0, 137)}…` : preview
			return {
				id: `message-${conversation.id}`,
				kind: "message" as const,
				title,
				body,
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
	const isEnp = isEnpPortalRole(profile?.role)
	const messagesHref = isAdminRole(profile?.role) ? "/admin/messages" : "/qchat"
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id ?? ""

	const reviewsQ = useDocumentReviewRequestsQuery()
	const conversationsQ = useConversationsQuery()
	const enpRequestsQ = useEnpNotarialRequestsQuery(Boolean(userId))
	const myRequestsQ = useMyNotarialRequestsQuery(Boolean(userId))
	// Shared with Sessions / Transactions so payment and guest-invite refreshes hit one cache.
	// Guest-invite rows are included in list scope for both client and ENP roles.
	const appointmentsQ = useAppointmentsQuery({
		page: 1,
		limit: 100,
		order: "newest",
		// Staging shells from document-review quotes so clients see them in the bell.
		includeDocumentReviewQuoteStaging: true,
	})
	const appointments = React.useMemo(
		() => selectAppointmentList(appointmentsQ.data)?.items ?? [],
		[appointmentsQ.data]
	)
	// No polling here: the bell mounts on every page. Signing events refresh the list.
	const inviteSigningStates = useGuestInviteSigningStates(appointments, { poll: false })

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
		const offGuestInvited = subscribeQlegalEvent("sessions:guest-invited", invalidateAppointments)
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
			offGuestInvited()
			offPending()
			offMessage()
			offConversation()
			offRead()
			offHearingScheduled()
		}
	}, [queryClient])

	// Toasts for a payment come from EnpQuotePaidNotifier (with sound and a desktop alert);
	// this hook only keeps the bell's list.

	const notifications = React.useMemo(() => {
		const reviewItems = isEnp ? buildDocumentReviewNotifications(reviewsQ.data ?? []) : []
		const versionItems = userId ? buildVersionNotifications(reviewsQ.data ?? [], userId) : []
		const paymentItems = isEnp && userId ? buildPaymentNotifications(appointments, userId) : []
		const quoteItems =
			!isEnp && userId ? buildQuoteNotifications(appointments, reviewsQ.data ?? [], userId) : []
		// The builder reads the clock itself (its `nowMs` default), so this memo stays pure.
		const inviteItems = buildGuestInviteNotifications(appointments, undefined, inviteSigningStates)
		const messageItems = userId
			? buildMessageNotifications(
					(conversationsQ.data as Conversation[] | undefined) ?? [],
					userId,
					messagesHref
				)
			: []
		const notarialItems = userId
			? [
					...buildNotarialRequestNotifications(enpRequestsQ.data ?? [], "enp").map(item => ({
						...item,
						time: formatNotificationTime(new Date(item.sortAt)),
					})),
					...buildNotarialRequestNotifications(myRequestsQ.data ?? [], "client").map(item => ({
						...item,
						time: formatNotificationTime(new Date(item.sortAt)),
					})),
				]
			: []

		return [
			...reviewItems,
			...versionItems,
			...paymentItems,
			...quoteItems,
			...inviteItems,
			...messageItems,
			...notarialItems,
		].sort((a, b) => b.sortAt - a.sortAt)
	}, [
		reviewsQ.data,
		isEnp,
		appointments,
		inviteSigningStates,
		conversationsQ.data,
		enpRequestsQ.data,
		myRequestsQ.data,
		userId,
		messagesHref,
	])

	return {
		notifications,
		userId,
		isLoading: profileQ.isLoading || reviewsQ.isLoading || conversationsQ.isLoading,
	}
}

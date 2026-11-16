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
import { isAdminRole } from "@/features/auth/lib/admin-role"
import { useSessionBootstrapQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { getPeerName, useConversationsQuery } from "@/features/messages/api/messages.hooks"

import { enpIsRelatedToClientGovernmentId } from "../lib/client-government-id-notice"
import { buildGuestInviteNotifications } from "../lib/guest-invite-notifications"
import { paymentNotificationText, recentPaymentAppointments } from "../lib/payment-notifications"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export type SiteNotificationUrgency = "critical" | "accent" | "info"

export type SiteNotificationKind = "payment" | "upload" | "message" | "invite"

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

function manilaCalendarYmd(iso: string | null | undefined): string | null {
	if (!iso) return null
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return null
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(date)
	const year = parts.find(part => part.type === "year")?.value
	const month = parts.find(part => part.type === "month")?.value
	const day = parts.find(part => part.type === "day")?.value
	return year && month && day ? `${year}-${month}-${day}` : null
}

function clientIdNeedsEnpNotice(input: {
	state: string | null | undefined
	validUntil: string | null | undefined
	scheduledAt: string | null | undefined
	held?: boolean
}): boolean {
	if (input.held) return true
	if (
		input.state === "expired" ||
		input.state === "grace" ||
		input.state === "pending_review" ||
		input.state === "rejected"
	) {
		return true
	}
	if (input.state !== "expiring" && input.state !== "expires_today") return false
	const sessionYmd = manilaCalendarYmd(input.scheduledAt)
	return Boolean(input.validUntil && sessionYmd && input.validUntil < sessionYmd)
}

function buildClientGovernmentIdNotifications(
	appointments: Appointment[],
	reviews: DocumentReviewRequest[],
	userId: string
): SiteNotificationItem[] {
	const items: SiteNotificationItem[] = []
	for (const appointment of appointments) {
		if (appointment.enpId !== userId || appointment.viewerIsGuestInvitee) continue
		if (
			!clientIdNeedsEnpNotice({
				state: appointment.clientGovernmentIdState,
				validUntil: appointment.clientGovernmentIdValidUntil,
				scheduledAt: appointment.scheduledAt,
				held: appointment.clientGovernmentIdHeld,
			})
		) {
			continue
		}
		const state = appointment.clientGovernmentIdState
		items.push({
			id: `client-gov-id-${appointment.id}`,
			kind: "upload",
			title:
				state === "expiring" || state === "expires_today"
					? "Client ID may lapse before the session"
					: state === "pending_review"
						? "Client ID is pending review"
						: "Client government ID needs attention",
			body: `${appointment.clientName} · ${appointment.title}${
				appointment.clientGovernmentIdValidUntil
					? ` · valid until ${appointment.clientGovernmentIdValidUntil}`
					: ""
			}`,
			time: formatNotificationTime(appointment.updatedAt),
			href: `/appointments/${appointment.id}`,
			urgency:
				state === "expired" || state === "rejected" || appointment.clientGovernmentIdHeld
					? "critical"
					: "accent",
			sortAt: toTimestamp(appointment.updatedAt),
		})
	}
	for (const request of reviews) {
		if (
			!enpIsRelatedToClientGovernmentId({
				viewerUserId: userId,
				enpId: request.enpId,
				offers: request.offers,
			})
		) {
			continue
		}
		if (
			!clientIdNeedsEnpNotice({
				state: request.clientGovernmentIdState,
				validUntil: request.clientGovernmentIdValidUntil,
				scheduledAt: request.quoteScheduledAt,
				held: request.clientGovernmentIdHeld,
			})
		) {
			continue
		}
		const state = request.clientGovernmentIdState
		items.push({
			id: `client-gov-id-review-${request.id}`,
			kind: "upload",
			title:
				state === "expired" || state === "grace" || request.clientGovernmentIdHeld
					? "Client government ID has expired"
					: state === "pending_review"
						? "Client ID is pending review"
						: "Client ID may lapse before the session",
			body: `${request.clientName} · ${request.title}${
				request.clientGovernmentIdValidUntil
					? ` · valid until ${request.clientGovernmentIdValidUntil}`
					: ""
			}`,
			time: formatNotificationTime(request.updatedAt),
			href: `/upload-document/${request.id}`,
			urgency: "accent",
			sortAt: toTimestamp(request.updatedAt),
		})
	}
	return items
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
	const isEnp = profile?.role === "enp"
	const messagesHref = isAdminRole(profile?.role) ? "/admin/messages" : "/qchat"
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id ?? ""

	const reviewsQ = useDocumentReviewRequestsQuery()
	const conversationsQ = useConversationsQuery()
	// Shared with Sessions / Transactions so payment and guest-invite refreshes hit one cache.
	// Guest-invite rows are included in list scope for both client and ENP roles.
	const appointmentsQ = useAppointmentsQuery({ page: 1, limit: 100, order: "newest" })
	const appointments = React.useMemo(
		() => selectAppointmentList(appointmentsQ.data)?.items ?? [],
		[appointmentsQ.data]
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
		const clientIdItems =
			isEnp && userId
				? buildClientGovernmentIdNotifications(appointments, reviewsQ.data ?? [], userId)
				: []
		const versionItems = userId ? buildVersionNotifications(reviewsQ.data ?? [], userId) : []
		const paymentItems = isEnp && userId ? buildPaymentNotifications(appointments, userId) : []
		const inviteItems = buildGuestInviteNotifications(appointments)
		const messageItems = userId
			? buildMessageNotifications(
					(conversationsQ.data as Conversation[] | undefined) ?? [],
					userId,
					messagesHref
				)
			: []

		return [
			...reviewItems,
			...clientIdItems,
			...versionItems,
			...paymentItems,
			...inviteItems,
			...messageItems,
		].sort((a, b) => b.sortAt - a.sortAt)
	}, [reviewsQ.data, isEnp, appointments, conversationsQ.data, userId, messagesHref])

	return {
		notifications,
		userId,
		isLoading: profileQ.isLoading || reviewsQ.isLoading || conversationsQ.isLoading,
	}
}

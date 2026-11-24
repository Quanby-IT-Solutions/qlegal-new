"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { DocumentReviewRequest } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	ensureNotificationServiceWorker,
	showDocumentUploadDesktopNotification,
} from "@/features/settings/lib/desktop-notifications"
import { loadNotificationPreferences } from "@/features/settings/lib/notification-preferences"
import {
	playDocumentUploadNotificationSound,
	playDocumentUploadNotificationVoice,
} from "@/features/settings/lib/play-notification-sound"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC query key inference gap
const api = orpc as any

const INVALIDATE_DEBOUNCE_MS = 400
const RECENT_ALERT_TTL_MS = 60_000
const recentAlertIds = new Set<string>()

function markAlerted(alertId: string) {
	if (recentAlertIds.has(alertId)) return false
	recentAlertIds.add(alertId)
	window.setTimeout(() => recentAlertIds.delete(alertId), RECENT_ALERT_TTL_MS)
	return true
}

async function fetchReviewTitle(reviewRequestId: string): Promise<string | null> {
	try {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
		const review = (await (orpcClient as any).documentReviewRequest.get({
			id: reviewRequestId,
		})) as DocumentReviewRequest
		return review.title?.trim() || null
	} catch {
		return null
	}
}

type DocumentAlertKind = "open" | "pending"

/** Refresh secretary queues and surface toast/desktop alerts for new firm work. */
export function SecretaryRealtimeNotifier() {
	const router = useRouter()
	const queryClient = useQueryClient()

	React.useEffect(() => {
		void ensureNotificationServiceWorker()
	}, [])

	React.useEffect(() => {
		if (!("serviceWorker" in navigator)) return

		const onMessage = (event: MessageEvent) => {
			const data = event.data as { type?: string; url?: string } | undefined
			if (data?.type !== "qlegal:notification-navigate" || !data.url) return
			router.push(data.url as "/secretary/requests")
		}

		navigator.serviceWorker.addEventListener("message", onMessage)
		return () => navigator.serviceWorker.removeEventListener("message", onMessage)
	}, [router])

	React.useEffect(() => {
		let timeoutId: ReturnType<typeof setTimeout> | undefined

		const invalidate = () => {
			if (timeoutId !== undefined) clearTimeout(timeoutId)
			timeoutId = setTimeout(() => {
				timeoutId = undefined
				void queryClient.invalidateQueries({ queryKey: api.secretary.key() })
			}, INVALIDATE_DEBOUNCE_MS)
		}

		const alertDocumentUpload = (kind: DocumentAlertKind, reviewRequestId: string) => {
			invalidate()

			const prefs = loadNotificationPreferences()
			if (!prefs.documentUpdates) return
			if (!markAlerted(`document-${kind}-${reviewRequestId}`)) return

			if (prefs.documentUploadAlert === "sound") {
				playDocumentUploadNotificationSound()
			} else if (prefs.documentUploadAlert === "voice") {
				playDocumentUploadNotificationVoice()
			}

			const toastId = `secretary-document-upload-${reviewRequestId}`
			const destination = "/secretary/requests" as const
			const openDestination = () => {
				router.push(destination)
			}

			const description =
				kind === "open"
					? "A client uploaded documents to the shared pool — it appears under Requests."
					: "A client uploaded documents for your ENP's review."

			toast.message("New client document upload", {
				id: toastId,
				description,
				duration: 12_000,
				action: {
					label: "Open",
					onClick: openDestination,
				},
			})

			void showDocumentUploadDesktopNotification({
				body: description,
				tag: toastId,
				href: destination,
				onClickNavigate: openDestination,
			})

			void fetchReviewTitle(reviewRequestId).then(title => {
				if (!title) return
				const titledDescription =
					kind === "open"
						? `${title} is in the shared pool under Requests.`
						: `${title} is awaiting your ENP's review.`

				toast.message("New client document upload", {
					id: toastId,
					description: titledDescription,
					duration: 12_000,
					action: {
						label: "Open",
						onClick: openDestination,
					},
				})

				void showDocumentUploadDesktopNotification({
					body: titledDescription,
					tag: toastId,
					href: destination,
					onClickNavigate: openDestination,
				})
			})
		}

		const alertAppointmentPending = (appointmentId: string) => {
			invalidate()

			const prefs = loadNotificationPreferences()
			if (!prefs.appointmentReminders) return
			if (!markAlerted(`appointment-pending-${appointmentId}`)) return

			const toastId = `secretary-appointment-pending-${appointmentId}`
			const destination = "/secretary/requests?view=appointments" as const
			const openDestination = () => {
				router.push(destination)
			}

			toast.message("New appointment request", {
				id: toastId,
				description: "A client requested an appointment with your ENP.",
				duration: 12_000,
				action: {
					label: "Open",
					onClick: openDestination,
				},
			})
		}

		const unsubscribers = [
			subscribeQlegalEvent("appointments:pending", payload => {
				alertAppointmentPending(payload.appointmentId)
			}),
			subscribeQlegalEvent("appointments:updated", invalidate),
			subscribeQlegalEvent("appointments:payment-updated", invalidate),
			subscribeQlegalEvent("appointment-reassignment:requested", invalidate),
			subscribeQlegalEvent("document-review:pending", payload => {
				alertDocumentUpload("pending", payload.reviewRequestId)
			}),
			subscribeQlegalEvent("document-review:open", payload => {
				alertDocumentUpload("open", payload.reviewRequestId)
			}),
			subscribeQlegalEvent("document-review:updated", invalidate),
		]

		return () => {
			if (timeoutId !== undefined) clearTimeout(timeoutId)
			for (const unsubscribe of unsubscribers) unsubscribe()
		}
	}, [queryClient, router])

	return null
}

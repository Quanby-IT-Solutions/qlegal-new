"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { DocumentReviewRequest } from "@repo/contracts"

import { showMobileBanner } from "@/core/lib/mobile-banner"
import { appointmentReviewHref } from "@/features/appointments/lib/appointment-review-link"
import { useSessionBootstrapQuery } from "@/features/dashboard/api/dashboard.hooks"
import { availableDocumentsHref } from "@/features/available-documents/lib/available-documents-route"
import {
	ensureNotificationServiceWorker,
	showDocumentUploadDesktopNotification,
} from "@/features/settings/lib/desktop-notifications"
import { loadNotificationPreferences } from "@/features/settings/lib/notification-preferences"
import {
	playDocumentUploadNotificationSound,
	playDocumentUploadNotificationVoice,
} from "@/features/settings/lib/play-notification-sound"
import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

const RECENT_ALERT_TTL_MS = 60_000
const recentAlertIds = new Set<string>()

function markAlerted(reviewRequestId: string) {
	if (recentAlertIds.has(reviewRequestId)) return false
	recentAlertIds.add(reviewRequestId)
	window.setTimeout(() => recentAlertIds.delete(reviewRequestId), RECENT_ALERT_TTL_MS)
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

type UploadKind = "open" | "pending"

/**
 * In-app toast + OS desktop notification (+ optional sound/voice) when a principal uploads.
 * Respects Settings → Notifications preferences (browser-local).
 *
 * Shared-pool (`document-review:open`) alerts are suppressed in firm / enterprise workspace:
 * Available Documents hides open-pool rows there, so Open would land on an empty list.
 * Directed (`pending`) uploads for this ENP still alert in either workspace.
 */
export function EnpDocumentUploadNotifier() {
	const router = useRouter()
	const queryClient = useQueryClient()
	const profileQ = useSessionBootstrapQuery()
	const activeContext = profileQ.data?.activeContext

	React.useEffect(() => {
		void ensureNotificationServiceWorker()
	}, [])

	React.useEffect(() => {
		if (!("serviceWorker" in navigator)) return

		const onMessage = (event: MessageEvent) => {
			const data = event.data as { type?: string; url?: string } | undefined
			if (data?.type !== "qlegal:notification-navigate" || !data.url) return
			router.push(data.url as "/appointments")
		}

		navigator.serviceWorker.addEventListener("message", onMessage)
		return () => navigator.serviceWorker.removeEventListener("message", onMessage)
	}, [router])

	React.useEffect(() => {
		const alertUpload = (kind: UploadKind, reviewRequestId: string) => {
			const prefs = loadNotificationPreferences()
			if (!prefs.documentUpdates) return
			if (!markAlerted(reviewRequestId)) return

			// Keep Reviews and Available Documents in sync — Open deep-links to the latter for
			// shared-pool uploads, and that list uses a separate query key from `list`.
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })

			if (prefs.documentUploadAlert === "sound") {
				playDocumentUploadNotificationSound()
			} else if (prefs.documentUploadAlert === "voice") {
				playDocumentUploadNotificationVoice()
			}

			const toastId = `document-upload-${reviewRequestId}`
			const description =
				kind === "open"
					? "A client uploaded documents to the shared pool — approve it from Available Documents."
					: "A client uploaded documents for your review."

			const destination =
				kind === "open"
					? availableDocumentsHref(reviewRequestId)
					: appointmentReviewHref(reviewRequestId)
			const absoluteDestination =
				typeof window !== "undefined"
					? new URL(destination, window.location.origin).href
					: destination
			const openDestination = () => {
				// Refresh before navigate so a background tab does not open a stale empty list.
				void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
				router.push(destination as Route)
			}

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
				href: absoluteDestination,
				onClickNavigate: openDestination,
			})

			void fetchReviewTitle(reviewRequestId).then(title => {
				if (!title) return
				const titledDescription =
					kind === "open"
						? `${title} is available to approve in Available Documents.`
						: `${title} is awaiting your review.`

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
					href: absoluteDestination,
					onClickNavigate: openDestination,
				})
			})
		}

		const offOpen = subscribeQlegalEvent("document-review:open", payload => {
			// Firm / enterprise workspace cannot browse or claim the shared pool.
			if (activeContext === "firm") return
			alertUpload("open", payload.reviewRequestId)
		})
		const offPending = subscribeQlegalEvent("document-review:pending", payload => {
			alertUpload("pending", payload.reviewRequestId)
		})
		const offFailedAttempt = subscribeQlegalEvent(
			"document-review:failed-upload-attempt",
			payload => {
				const prefs = loadNotificationPreferences()
				if (!prefs.documentUpdates) return
				if (!markAlerted(`failed-${payload.attemptId}`)) return

				void queryClient.invalidateQueries({
					queryKey: api.documentReviewRequest.listFailedUploadAttempts.key(),
				})

				const clientLabel = payload.clientName?.trim() || "A client"
				const description = payload.viaQrInvite
					? `${clientLabel} tried to upload via your QR code, but it did not go through.`
					: `${clientLabel} tried to upload to you, but it did not go through.`

				toast.message("Client upload did not go through", {
					id: `failed-upload-${payload.attemptId}`,
					description,
					duration: 12_000,
				})
				showMobileBanner({
					id: `failed-upload-${payload.attemptId}`,
					title: "Client upload did not go through",
					description,
				})
			}
		)

		return () => {
			offOpen()
			offPending()
			offFailedAttempt()
		}
	}, [activeContext, queryClient, router])

	return null
}

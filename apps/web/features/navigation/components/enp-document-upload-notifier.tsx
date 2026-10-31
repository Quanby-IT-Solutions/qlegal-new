"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { DocumentReviewRequest } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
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
 */
export function EnpDocumentUploadNotifier() {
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

			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.list.key() })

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
				kind === "open" ? availableDocumentsHref(reviewRequestId) : "/appointments"
			const openDestination = () => {
				router.push(destination as "/appointments")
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
				href: destination,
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
					href: destination,
					onClickNavigate: openDestination,
				})
			})
		}

		const offOpen = subscribeQlegalEvent("document-review:open", payload => {
			alertUpload("open", payload.reviewRequestId)
		})
		const offPending = subscribeQlegalEvent("document-review:pending", payload => {
			alertUpload("pending", payload.reviewRequestId)
		})
		const offDecision = subscribeQlegalEvent("document-review:updated", payload => {
			if (payload.clientEnpDecision !== "accepted" && payload.clientEnpDecision !== "denied") return
			if (!markAlerted(`${payload.reviewRequestId}:${payload.clientEnpDecision}`)) return
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
			const accepted = payload.clientEnpDecision === "accepted"
			const goToReview = () => {
				router.push(
					(accepted
						? `/upload-document/${payload.reviewRequestId}`
						: availableDocumentsHref(payload.reviewRequestId)) as "/appointments"
				)
			}
			toast.message(accepted ? "Client accepted you" : "Client denied you", {
				id: `enp-decision-${payload.reviewRequestId}`,
				description: accepted
					? "You can send the quote now."
					: "The upload is back in the pool. You can approve it again in 30 minutes.",
				duration: 12_000,
				action: { label: "Open", onClick: goToReview },
			})
		})

		return () => {
			offOpen()
			offPending()
			offDecision()
		}
	}, [queryClient, router])

	return null
}

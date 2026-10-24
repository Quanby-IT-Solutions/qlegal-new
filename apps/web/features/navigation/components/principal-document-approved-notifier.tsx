"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { DocumentReviewRequest } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { clientMustDecideAssignedEnp } from "@/features/document-review/lib/client-enp-decision"
import { notifyPrincipalReviewAttention } from "@/features/document-review/lib/notify-principal-review-attention"
import type { PrincipalReviewAttentionStatus } from "@/features/document-review/lib/principal-review-approved-signal"
import { ensureNotificationServiceWorker } from "@/features/settings/lib/desktop-notifications"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

async function fetchReview(reviewRequestId: string): Promise<DocumentReviewRequest | null> {
	try {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
		return (await (orpcClient as any).documentReviewRequest.get({
			id: reviewRequestId,
		})) as DocumentReviewRequest
	} catch {
		return null
	}
}

/**
 * Principal-only global listener: when an ENP sends a quote / approves, toast + card glow
 * even if the principal is not currently on Book Appointment.
 * Never mounts for ENP roles (see site-nav).
 */
export function PrincipalDocumentApprovedNotifier() {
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
			router.push(data.url as "/book-appointments")
		}

		navigator.serviceWorker.addEventListener("message", onMessage)
		return () => navigator.serviceWorker.removeEventListener("message", onMessage)
	}, [router])

	React.useEffect(() => {
		const goToUploads = () => {
			router.push("/book-appointments")
		}

		const goToReview = (reviewRequestId: string) => {
			router.push(`/upload-document/${reviewRequestId}` as "/book-appointments")
		}

		const alertPrincipal = (reviewRequestId: string, status: PrincipalReviewAttentionStatus) => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.list.key() })

			const shown = notifyPrincipalReviewAttention({
				reviewRequestId,
				status,
				onOpen: status === "enp_decision" ? () => goToReview(reviewRequestId) : goToUploads,
			})
			if (!shown) return

			void fetchReview(reviewRequestId).then(review => {
				const title = review?.title?.trim()
				if (!title) return
				const toastId = `document-review-${status}-${reviewRequestId}`
				const description =
					status === "quote_sent"
						? `${title} has a quote ready for your review.`
						: status === "enp_decision"
							? `${title} needs you to accept or deny the notary.`
							: `${title} was approved by a notary.`
				toast.message(
					status === "quote_sent"
						? "Quote ready"
						: status === "enp_decision"
							? "Notary approved your upload"
							: "Document approved",
					{
						id: toastId,
						description,
						duration: 12_000,
						action: {
							label: "Open",
							onClick: status === "enp_decision" ? () => goToReview(reviewRequestId) : goToUploads,
						},
					}
				)
			})
		}

		const offUpdated = subscribeQlegalEvent("document-review:updated", payload => {
			if (payload.status === "quote_sent" || payload.status === "approved") {
				alertPrincipal(payload.reviewRequestId, payload.status)
				return
			}
			if (payload.status !== "pending") return
			void fetchReview(payload.reviewRequestId).then(review => {
				if (!review || !clientMustDecideAssignedEnp(review)) return
				alertPrincipal(review.id, "enp_decision")
			})
		})

		return () => {
			offUpdated()
		}
	}, [queryClient, router])

	return null
}

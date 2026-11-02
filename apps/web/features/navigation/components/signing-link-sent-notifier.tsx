"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { subscribeQlegalEvent } from "@/services/ws/ws-client"

const ROLE_LABELS = {
	principal: "principal",
	witness: "witness",
	enp: "notary (ENP)",
} as const

/**
 * Global listener for signers: when an ENP sends IEN signing links, toast the recipient
 * with a shortcut to the sign page, wherever they are in the app.
 */
export function SigningLinkSentNotifier() {
	const router = useRouter()

	React.useEffect(() => {
		return subscribeQlegalEvent("quicksign:signing-link-sent", payload => {
			const url = payload.signDocumentUrl.trim()
			if (!url) return

			const openSignPage = () => {
				try {
					const target = new URL(url, window.location.origin)
					if (target.origin === window.location.origin) {
						router.push(`${target.pathname}${target.search}` as "/")
						return
					}
				} catch {
					// fall through to a full navigation
				}
				window.location.assign(url)
			}

			const reviewRequestId = payload.reviewRequestId?.trim()
			const openDetailsPage = () => {
				router.push(`/upload-document/${reviewRequestId}` as "/")
			}

			const multiDoc =
				payload.documentCount && payload.documentCount > 1 && payload.documentIndex
					? ` (document ${payload.documentIndex} of ${payload.documentCount})`
					: ""

			// SE-6: the link also lands in QChat; the notification says so.
			toast.message("Your session link is in QChat", {
				id: `signing-link-${url}`,
				description: `Your notary sent you a ${ROLE_LABELS[payload.role]} signing link for ${payload.documentTitle}${multiDoc}. Check QChat for the link.`,
				duration: 15_000,
				action: reviewRequestId
					? { label: "Open", onClick: openDetailsPage }
					: { label: "Sign now", onClick: openSignPage },
			})
		})
	}, [router])

	return null
}

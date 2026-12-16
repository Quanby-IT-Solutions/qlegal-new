"use client"

import { useEffect } from "react"

import { authClient } from "@/services/better-auth/auth-client"
import { acquireQlegalSocketConnection, destroyQlegalSocket } from "@/services/ws/ws-client"
import { IdentityRealtimeSync } from "@/features/kyc/components/identity-realtime-sync"
import { KycNameReviewDialog } from "@/features/kyc/components/kyc-name-review-dialog"
import { ChatNotificationSoundListener } from "@/features/messages/components/chat-notification-sound-listener"
import { ChatTabUnreadBadge } from "@/features/messages/components/chat-tab-unread-badge"

/**
 * Keeps a single authenticated WebSocket per browser tab for `/events`.
 * Mounted from the authenticated `(site)` layout only.
 */
export function SiteRealtimeClient() {
	const { data: session, isPending } = authClient.useSession()

	useEffect(() => {
		if (isPending) {
			return
		}
		if (!session?.user?.id) {
			destroyQlegalSocket()
			return
		}
		return acquireQlegalSocketConnection()
	}, [isPending, session?.user?.id])

	return session?.user?.id ? (
		<>
			<IdentityRealtimeSync />
			<KycNameReviewDialog />
			<ChatNotificationSoundListener />
			<ChatTabUnreadBadge />
		</>
	) : null
}

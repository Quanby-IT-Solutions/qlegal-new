"use client"

import { cn } from "@/core/lib/utils"
import { useUnreadForPeer } from "@/features/messages/api/messages.hooks"
import { formatUnreadBadgeCount } from "@/features/messages/lib/unread-for-peer"

/**
 * Unread-count dot for a button that opens the QChat thread with `peerUserId`.
 *
 * Put it inside a `relative` button; it sits on the top-right corner like the
 * notification bell's badge, and renders nothing when the thread is read.
 */
export function DmPeerUnreadBadge({
	peerUserId,
	className,
}: {
	peerUserId: string | null | undefined
	className?: string
}) {
	const unread = useUnreadForPeer(peerUserId)
	if (unread <= 0) return null

	return (
		<span
			data-testid="dm-peer-unread-badge"
			className={cn(
				"bg-primary text-primary-foreground ring-background pointer-events-none absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.5625rem] font-semibold tabular-nums ring-2",
				className
			)}
		>
			<span aria-hidden>{formatUnreadBadgeCount(unread)}</span>
			<span className="sr-only">
				{unread === 1 ? "1 unread message" : `${unread} unread messages`}
			</span>
		</span>
	)
}

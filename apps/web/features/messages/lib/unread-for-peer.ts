import type { Conversation } from "@repo/contracts"

/**
 * Unread messages in the DM thread(s) with one peer.
 *
 * Matches conversations the same way `DmPeerChatSheet` finds the thread it opens
 * (`participantIds` contains the peer), so a badge counts exactly what the sheet shows.
 */
export function unreadCountForPeer(
	conversations: readonly Conversation[] | null | undefined,
	peerUserId: string | null | undefined
): number {
	if (!peerUserId || !Array.isArray(conversations)) return 0
	return conversations.reduce((total, conversation) => {
		if (!conversation.participantIds.includes(peerUserId)) return total
		const count = Number(conversation.unreadCount)
		return Number.isFinite(count) && count > 0 ? total + count : total
	}, 0)
}

/** Same cap the sidebar QChat badge and the notification bell use. */
export function formatUnreadBadgeCount(count: number): string {
	return count > 9 ? "9+" : String(count)
}

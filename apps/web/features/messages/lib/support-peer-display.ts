import type { Conversation } from "@/features/messages/api/messages.hooks"

export const ENA_SUPPORT_DISPLAY_NAME = "Electronic Notarial Admin"
export const ENA_SUPPORT_TAG = "Supreme Court ENA"

export const QUANBY_TECH_SUPPORT_DISPLAY_NAME = "Quanby Legal Tech Team"
export const QUANBY_TECH_SUPPORT_TAG = "Quanby Legal tech"

export function getPeerSupportTag(
	conversation: Conversation,
	currentUserId: string
): string | null {
	const idx = conversation.participantIds.findIndex(id => id !== currentUserId)
	const i = idx >= 0 ? idx : 0
	return conversation.participantSupportTags?.[i] ?? null
}

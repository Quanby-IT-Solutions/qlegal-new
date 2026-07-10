import type { Conversation } from "@/features/messages/api/messages.hooks"
import { getPeerName } from "@/features/messages/api/messages.hooks"

export const QUANBY_LEGAL_SENDER_NAME = "Quanby Legal"

export function isQuanbyLegalConversation(
	conversation: Conversation,
	currentUserId: string
): boolean {
	return getPeerName(conversation, currentUserId) === QUANBY_LEGAL_SENDER_NAME
}

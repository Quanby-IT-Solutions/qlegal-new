import { getPeerName, type Conversation } from "@/features/messages/api/messages.hooks"

export const QUANBY_LEGAL_SENDER_NAME = "Quanby Legal"

export function isQuanbyLegalConversation(
	conversation: Conversation,
	currentUserId: string
): boolean {
	return getPeerName(conversation, currentUserId) === QUANBY_LEGAL_SENDER_NAME
}

const PASSWORD_LABEL = "Document password:"

export type DocumentPasswordNotice = {
	documentName: string | null
	password: string
	metaLines: string[]
}

/**
 * Parse a Quanby Legal password notice into structured parts so the UI can render
 * the password on its own prominent line. Returns null for non-password notices.
 */
export function parseDocumentPasswordNotice(content: string): DocumentPasswordNotice | null {
	const lines = content.split("\n").map(line => line.trim())
	const passwordLineIndex = lines.findIndex(line => line.startsWith(PASSWORD_LABEL))
	if (passwordLineIndex === -1) return null

	const password = lines[passwordLineIndex]!.slice(PASSWORD_LABEL.length).trim()
	if (!password) return null

	const documentName = lines.slice(0, passwordLineIndex).find(Boolean) ?? null
	const metaLines = lines.slice(passwordLineIndex + 1).filter(Boolean)

	return { documentName, password, metaLines }
}

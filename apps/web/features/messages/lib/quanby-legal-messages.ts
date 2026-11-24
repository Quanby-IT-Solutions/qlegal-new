import { brand } from "@/core/brand/brand"
import { getPeerName, type Conversation } from "@/features/messages/api/messages.hooks"

/** Historical + white-label system sender names used for detection. */
const SYSTEM_SENDER_NAMES = new Set([brand.operator, brand.shortName, brand.name, "qLegal"])

/** Stable system user id from the backend Quanby Legal messaging account. */
const QUANBY_LEGAL_SYSTEM_USER_ID = "quanby-legal-system"

export const QUANBY_LEGAL_SENDER_NAME = brand.shortName
/** Avatar initials for the Quanby Legal system sender. */
export const QUANBY_LEGAL_SENDER_INITIALS = brandInitials(brand.shortName)

/** First letter of each word of the brand's short name: `Quanby Legal` -> `QL`, `Notario.PH` -> `NP`. */
export function brandInitials(name: string): string {
	const words = name.split(/[^A-Za-z0-9]+/).filter(Boolean)
	return words
		.map(word => word[0])
		.join("")
		.toUpperCase()
		.slice(0, 2)
}

export function isQuanbyLegalConversation(
	conversation: Conversation,
	currentUserId: string
): boolean {
	if (conversation.participantIds.some(id => id === QUANBY_LEGAL_SYSTEM_USER_ID)) {
		return true
	}
	return SYSTEM_SENDER_NAMES.has(getPeerName(conversation, currentUserId))
}

export function systemSenderDisplayName(name: string): string {
	return SYSTEM_SENDER_NAMES.has(name) ? QUANBY_LEGAL_SENDER_NAME : name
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

export type CommissionHearingNotice = {
	title: string
	bodyLines: string[]
	lobbyUrl: string | null
}

/** Parse a Quanby Legal commission hearing schedule/invite system DM. */
export function parseCommissionHearingNotice(content: string): CommissionHearingNotice | null {
	const lines = content.split("\n").map(line => line.trim())
	const title = lines[0] ?? ""
	if (
		title !== "Commission summary hearing scheduled" &&
		title !== "Commission summary hearing invite"
	) {
		return null
	}

	const urlLine = [...lines]
		.reverse()
		.find(line => /^https?:\/\//i.test(line) || line.startsWith("/"))
	const bodyLines = lines.slice(1).filter(line => line && line !== urlLine)

	return {
		title,
		bodyLines,
		lobbyUrl: urlLine ?? null,
	}
}

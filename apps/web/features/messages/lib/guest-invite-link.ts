const GUEST_INVITE_URL_RE =
	/https?:\/\/[^\s]+\/appointments\/[^/\s?#]+\/(meeting|ien-sign)(?:\?[^\s]*)?/gi

export type GuestInviteLinkKind = "meeting" | "signing"

export type ParsedGuestInviteLinkMessage = {
	joinUrl: string
	kind: GuestInviteLinkKind
	body: string
}

function trimTrailingPunctuation(url: string): string {
	return url.replace(/[),.;]+$/u, "")
}

export function parseGuestInviteLinkMessage(content: string): ParsedGuestInviteLinkMessage | null {
	const text = content.trim()
	if (!text) return null
	const matches = [...text.matchAll(GUEST_INVITE_URL_RE)]
	if (matches.length === 0 || !matches[0]?.[0]) return null
	const joinUrl = trimTrailingPunctuation(matches[0][0])
	const kind: GuestInviteLinkKind = /\/ien-sign(?:\?|$)/i.test(joinUrl) ? "signing" : "meeting"
	const body = text
		.replace(joinUrl, "")
		.replace(/\n{3,}/g, "\n\n")
		.trim()
	return { joinUrl, kind, body }
}

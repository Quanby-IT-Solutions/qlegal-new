import { isAdminRole } from "@/features/auth/lib/admin-role"

/** QChat path that asks who this ENP or lawyer is before the thread opens. */
export function profileChatPath(userId: string): string {
	return `/qchat?with=${encodeURIComponent(userId)}`
}

/**
 * Same inbox the public `/qchat` page forwards to. Secretary and warehouse
 * keep their own routes when the user is already there.
 */
export function messagesInboxPath(role: string | null | undefined): string {
	if (isAdminRole(role)) return "/admin/messages"
	if (role === "sales") return "/sales/messages"
	if (role === "accounting") return "/accounting/messages"
	return "/qchat"
}

/** Full QChat thread after a profile "Chat with me" message is sent. */
export function messagesThreadPath(
	role: string | null | undefined,
	conversationId: string,
	pathname?: string | null
): string {
	const staysOnThisInbox =
		pathname === "/qchat" ||
		pathname === "/messages" ||
		pathname?.endsWith("/qchat") ||
		pathname?.endsWith("/messages")
	const inbox = staysOnThisInbox ? pathname : messagesInboxPath(role)
	return `${inbox}?conversation=${encodeURIComponent(conversationId)}`
}

/**
 * Directory deep link that reopens the "Chat with me" modal on the consultation
 * page. Sign-in returns people here instead of QChat: the chat starts where they
 * were browsing, and only sending a message moves them to their inbox.
 */
export function consultationChatPath(
	userId: string,
	purpose?: "consultation" | "notarization"
): string {
	const params = new URLSearchParams()
	if (purpose === "notarization") params.set("purpose", purpose)
	params.set("chat", userId)
	return `/consultation?${params.toString()}`
}

/**
 * Guest entry for a profile QR or "Chat with me" link. Sign-in handles new
 * accounts too (the page links to register), and both keep the consultation
 * return path so the modal reopens on the professional they picked.
 */
export function profileChatAuthPath(
	userId: string,
	purpose?: "consultation" | "notarization"
): string {
	return `/login?redirect=${encodeURIComponent(consultationChatPath(userId, purpose))}`
}

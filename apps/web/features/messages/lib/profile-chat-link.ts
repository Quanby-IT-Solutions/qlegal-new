import { isAdminRole } from "@/features/auth/lib/admin-role"

/** QChat path that asks who this ENP or lawyer is before the thread opens. */
export function profileChatPath(userId: string): string {
	return `/messages?with=${encodeURIComponent(userId)}`
}

/**
 * Same inbox the public `/messages` page forwards to. Secretary and warehouse
 * keep their own routes when the user is already there.
 */
export function messagesInboxPath(role: string | null | undefined): string {
	if (isAdminRole(role)) return "/admin/messages"
	if (role === "sales") return "/sales/messages"
	if (role === "accounting") return "/accounting/messages"
	return "/messages"
}

/** Full QChat thread after a profile "Chat with me" message is sent. */
export function messagesThreadPath(
	role: string | null | undefined,
	conversationId: string,
	pathname?: string | null
): string {
	const inbox =
		pathname === "/messages" || pathname?.endsWith("/messages") ? pathname : messagesInboxPath(role)
	return `${inbox}?conversation=${encodeURIComponent(conversationId)}`
}

/**
 * Guest entry for a profile QR or "Chat with me" link.
 * People without an account create one here; the register page still links to sign-in
 * and both keep the QChat return path.
 */
export function profileChatAuthPath(userId: string): string {
	return `/register?redirect=${encodeURIComponent(profileChatPath(userId))}`
}

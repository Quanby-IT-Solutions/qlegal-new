/** QChat path that asks who this ENP or lawyer is before the thread opens. */
export function profileChatPath(userId: string): string {
	return `/messages?with=${encodeURIComponent(userId)}`
}

/**
 * Guest entry for a profile QR or "Chat with me" link.
 * People without an account create one here; the register page still links to sign-in
 * and both keep the QChat return path.
 */
export function profileChatAuthPath(userId: string): string {
	return `/register?redirect=${encodeURIComponent(profileChatPath(userId))}`
}

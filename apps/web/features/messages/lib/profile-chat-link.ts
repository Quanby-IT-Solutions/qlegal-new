/** QChat path that opens a conversation with this ENP or lawyer. */
export function profileChatPath(userId: string): string {
	return `/messages?with=${encodeURIComponent(userId)}`
}

/** Login/register entry that keeps the chat path through the auth gates. */
export function profileChatAuthPath(userId: string): string {
	return `/login?redirect=${encodeURIComponent(profileChatPath(userId))}`
}

import { authClient } from "@/services/better-auth/auth-client"
import { clearBetterAuthBrowserState } from "@/features/auth/lib/clear-better-auth-cookies"

/**
 * Clears leftover auth cookies before starting a Google (or other social) OAuth flow.
 *
 * Better Auth stores `session_token` and `oauth_state` as HttpOnly cookies, so a
 * document.cookie wipe alone cannot remove them. A stale session is a common cause of
 * opaque `internal_server_error` / state failures on the next Google callback.
 *
 * We call `signOut` first (server Set-Cookie clears HttpOnly), then expire any
 * leftover non-HttpOnly / wrong-domain cookies the browser can still see.
 */
export async function prepareFreshAuthSignIn(): Promise<void> {
	try {
		await authClient.signOut()
	} catch {
		// Already logged out or API briefly unreachable — still clear what we can.
	}
	clearBetterAuthBrowserState()
	try {
		authClient.$store.notify("$sessionSignal")
	} catch {
		// Older Better Auth clients may not expose the store; cookie/storage cleanup is enough.
	}
}

export async function prepareFreshOAuthSignIn(): Promise<void> {
	await prepareFreshAuthSignIn()
}

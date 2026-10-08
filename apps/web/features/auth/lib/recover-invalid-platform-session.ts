import { authClient } from "@/services/better-auth/auth-client"

import { clearBetterAuthBrowserState } from "./clear-better-auth-cookies"

export async function recoverInvalidPlatformSession() {
	try {
		await authClient.signOut()
	} catch {
		/* A stale cross-platform cookie can also make sign-out fail; still clear client state. */
	}
	clearBetterAuthBrowserState()
	window.location.replace("/login")
}

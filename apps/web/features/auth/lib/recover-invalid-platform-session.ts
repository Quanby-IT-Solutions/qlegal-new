import { authClient } from "@/services/better-auth/auth-client"

import { clearBetterAuthBrowserState } from "./clear-better-auth-cookies"

export async function recoverInvalidPlatformSession(options?: { redirectToLogin?: boolean }) {
	try {
		await authClient.signOut()
	} catch {
		/* A stale cross-platform cookie can also make sign-out fail; still clear client state. */
	}
	clearBetterAuthBrowserState()
	if (options?.redirectToLogin === false) return
	if (window.location.pathname === "/login") return
	window.location.replace("/login")
}

import "server-only"

import { cookies } from "next/headers"

import { isAuthSessionCookieName } from "@/core/lib/auth-session-cookie"
import { getCookieHeader } from "@/core/lib/cookie-utils"

const BETTER_AUTH_COOKIE_MARKER = "better-auth."

/**
 * Expire all Better Auth cookies server-side via Set-Cookie headers.
 *
 * This handles HttpOnly cookies that `document.cookie` cannot touch — the main
 * cause of redirect loops when `BETTER_AUTH_COOKIE_DOMAIN` was previously set
 * and then removed. The browser still sends the old parent-domain cookies, the
 * backend rejects them, SSR redirects to "/", and the cycle repeats because
 * the client-side cleanup cannot reach HttpOnly cookies.
 *
 * Call this when SSR confirms the session is definitively invalid (not just
 * unreachable) while auth cookies are still present in the request.
 */
export async function expireStaleAuthCookiesServer(): Promise<void> {
	const cookieHeader = await getCookieHeader()
	if (!cookieHeader) return

	const cookieStore = await cookies()
	const staleNames: string[] = []

	for (const part of cookieHeader.split(";")) {
		const name = part.trim().split("=")[0]?.trim()
		if (!name) continue
		if (isAuthSessionCookieName(name) || name.includes(BETTER_AUTH_COOKIE_MARKER)) {
			staleNames.push(name)
		}
	}

	for (const name of staleNames) {
		cookieStore.set(name, "", {
			path: "/",
			maxAge: 0,
			httpOnly: true,
			secure: true,
			sameSite: "lax",
		})
	}
}

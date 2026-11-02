import "server-only"

import { cookies } from "next/headers"

import { isAuthSessionCookieName } from "@/core/lib/auth-session-cookie"
import { getCookieHeader } from "@/core/lib/cookie-utils"

const BETTER_AUTH_COOKIE_MARKER = "better-auth."

/**
 * Parent domains this product has historically used for auth cookies.
 * Must match the backend's LEGACY_AUTH_COOKIE_PARENT_DOMAINS so we expire
 * every variant the browser might still be sending.
 */
const LEGACY_PARENT_DOMAINS = [".quanbyit.com", ".quanbyai.com"] as const
const COOKIE_PATHS = ["/", "/api", "/api/v1", "/api/v1/auth"] as const

function cookieDomainVariants(): string[] {
	const domains: string[] = []

	for (const legacy of LEGACY_PARENT_DOMAINS) {
		domains.push(legacy)
		domains.push(legacy.replace(/^\./, ""))
	}

	const host =
		typeof process !== "undefined"
			? // eslint-disable-next-line no-restricted-properties
				process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || ""
			: ""
	if (host) {
		try {
			const hostname = new URL(host).hostname
			const labels = hostname.split(".")
			if (labels.length >= 2) {
				domains.push(`.${labels.slice(-2).join(".")}`)
			}
			if (labels.length >= 3) {
				domains.push(`.${labels.slice(-3).join(".")}`)
			}
		} catch {
			/* invalid URL — skip */
		}
	}

	return [...new Set(domains)]
}

/**
 * Expire all Better Auth cookies server-side via Set-Cookie headers.
 *
 * To properly expire a cookie the Set-Cookie must match the Domain + Path
 * the cookie was originally created with. We iterate all known domain
 * variants (host-only, legacy parent domains, derived parent domains)
 * and all paths Better Auth has used.
 *
 * This handles HttpOnly cookies that `document.cookie` cannot touch — the main
 * cause of redirect loops when `BETTER_AUTH_COOKIE_DOMAIN` was previously set
 * and then removed.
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

	if (staleNames.length === 0) return

	const domains = cookieDomainVariants()
	const forceSecure =
		// eslint-disable-next-line no-restricted-properties
		(process.env.BETTER_AUTH_URL?.startsWith("https://") ?? false) ||
		// eslint-disable-next-line no-restricted-properties
		(process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ?? false)

	for (const name of staleNames) {
		for (const path of COOKIE_PATHS) {
			// Only delete domain-scoped (parent-domain) cookies.
			// This avoids deleting the freshly created host-only cookies that
			// may exist right after a successful sign-in, which would otherwise
			// cause a bounce back to /login.
			for (const domain of domains) {
				cookieStore.set(name, "", {
					path,
					maxAge: 0,
					domain,
					httpOnly: true,
					...(forceSecure ? { secure: true } : {}),
				})
			}
		}
	}
}

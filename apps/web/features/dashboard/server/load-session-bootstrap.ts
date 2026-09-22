import "server-only"

import { cache } from "react"

import type { SessionBootstrap } from "@repo/contracts"

import { getCookieHeader } from "@/core/lib/cookie-utils"
import { env } from "@/env"

function nestApiBase(): string {
	const internal = env.INTERNAL_API_BASE_URL?.replace(/\/$/, "")
	if (internal) return internal
	if (env.NODE_ENV === "development") {
		const proxyOrigin = env.BACKEND_PROXY_ORIGIN?.replace(/\/$/, "") ?? "http://127.0.0.1:3080"
		return `${proxyOrigin}/api`
	}
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

/**
 * Keep this generous and aligned with `loadDashboardProfile`: if bootstrap times out
 * first, SiteNav used to paint Client Portal + "Apply as ENP" while `/profile/me`
 * still returned ENP dashboard content on the same page.
 */
const BOOTSTRAP_FETCH_TIMEOUT_MS = env.NODE_ENV === "development" ? 10_000 : 12_000

/**
 * Slim session read for authenticated layouts. Deduped per request via React.cache.
 * Does not run `/profile/me` side effects.
 *
 * Returns `null` on missing cookie, non-OK response, or timeout/network error.
 * Callers must NOT treat `null` as role=`client`.
 */
export const loadSessionBootstrap = cache(async (): Promise<SessionBootstrap | null> => {
	const cookie = await getCookieHeader()
	if (!cookie.trim()) return null

	const base = nestApiBase()
	const version = env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")
	const url = `${base}/${version}/profile/bootstrap`

	try {
		const res = await fetch(url, {
			headers: { cookie },
			cache: "no-store",
			signal: AbortSignal.timeout(BOOTSTRAP_FETCH_TIMEOUT_MS),
		})
		if (!res.ok) return null
		return (await res.json()) as SessionBootstrap
	} catch {
		return null
	}
})

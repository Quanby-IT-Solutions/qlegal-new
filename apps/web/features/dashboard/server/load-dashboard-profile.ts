import "server-only"

import { cache } from "react"

import type { UserProfile } from "@repo/contracts"

import { getCookieHeader } from "@/core/lib/cookie-utils"
import { env } from "@/env"

/**
 * Resolve Nest `/api` base URL for server-side fetches.
 * Prefer INTERNAL_API_BASE_URL (Docker). In local dev, call Nest directly via
 * BACKEND_PROXY_ORIGIN (same var next.config.ts uses for rewrites) so cookies
 * forwarded from the incoming Next request always reach Better Auth / oRPC,
 * and so devs running Nest on a non-default port are picked up automatically.
 */
function nestApiBase(): string {
	const internal = env.INTERNAL_API_BASE_URL?.replace(/\/$/, "")
	if (internal) return internal
	if (env.NODE_ENV === "development") {
		const proxyOrigin = env.BACKEND_PROXY_ORIGIN?.replace(/\/$/, "") ?? "http://127.0.0.1:3080"
		return `${proxyOrigin}/api`
	}
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

/** Fail fast when Nest is overloaded instead of hanging the whole RSC tree. */
const PROFILE_FETCH_TIMEOUT_MS = env.NODE_ENV === "development" ? 10_000 : 12_000

/**
 * Loads the current user profile on the server (RSC) using the browser Cookie header.
 * Deduped per request via React.cache — site layout previously hit `/profile/me` 3×.
 *
 * Keep this timeout ≥ `loadSessionBootstrap` so a slow Nest cannot leave the shell on
 * "client" while the dashboard page still receives a successful ENP `/profile/me`.
 */
export const loadDashboardProfile = cache(async (): Promise<UserProfile | null> => {
	const cookie = await getCookieHeader()
	if (!cookie.trim()) return null

	const base = nestApiBase()
	const version = env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")
	const url = `${base}/${version}/profile/me`

	try {
		const res = await fetch(url, {
			headers: { cookie },
			cache: "no-store",
			signal: AbortSignal.timeout(PROFILE_FETCH_TIMEOUT_MS),
		})
		if (!res.ok) return null
		return (await res.json()) as UserProfile
	} catch {
		return null
	}
})

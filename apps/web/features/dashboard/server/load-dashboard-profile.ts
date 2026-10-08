import "server-only"

import { cache } from "react"

import type { UserProfile } from "@repo/contracts"

import { getCookieHeader } from "@/core/lib/cookie-utils"
import { getPlatformId, PLATFORM_ID_HEADER } from "@/core/lib/platform-id"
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
		const proxyOrigin = env.BACKEND_PROXY_ORIGIN?.replace(/\/$/, "") ?? "http://127.0.0.1:3200"
		return `${proxyOrigin}/api`
	}
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

/** Fail fast in dev when Nest is overloaded instead of hanging the whole RSC tree. */
/** Development gets at least production's budget — it is the slower environment. */
const PROFILE_FETCH_TIMEOUT_MS = 8_000

/**
 * Loads the current user profile on the server (RSC) using the browser Cookie header.
 * Deduped per request via React.cache — site layout previously hit `/profile/me` 3×.
 */
export const loadDashboardProfile = cache(async (): Promise<UserProfile | null> => {
	const cookie = await getCookieHeader()
	if (!cookie.trim()) return null

	const base = nestApiBase()
	const version = env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")
	const url = `${base}/${version}/profile/me`

	try {
		const res = await fetch(url, {
			headers: { cookie, [PLATFORM_ID_HEADER]: getPlatformId() },
			cache: "no-store",
			signal: AbortSignal.timeout(PROFILE_FETCH_TIMEOUT_MS),
		})
		if (!res.ok) {
			// eslint-disable-next-line no-console -- server-only diagnostic; silence here is what hid this failure
			console.warn(`[dashboard-profile] ${url} responded ${res.status}`)
			return null
		}
		return (await res.json()) as UserProfile
	} catch (error) {
		const reason =
			error instanceof Error && error.name === "TimeoutError"
				? `timed out after ${PROFILE_FETCH_TIMEOUT_MS}ms`
				: error instanceof Error
					? error.message
					: String(error)
		// eslint-disable-next-line no-console -- server-only diagnostic; silence here is what hid this failure
		console.warn(`[dashboard-profile] ${url} failed: ${reason}`)
		return null
	}
})

import "server-only"

import { cache } from "react"

import type { SessionBootstrap } from "@repo/contracts"

import { getCookieHeader } from "@/core/lib/cookie-utils"
import { env } from "@/env"

function nestApiBase(): string {
	const internal = env.INTERNAL_API_BASE_URL?.replace(/\/$/, "")
	if (internal) return internal
	if (env.NODE_ENV === "development") {
		const proxyOrigin = env.BACKEND_PROXY_ORIGIN?.replace(/\/$/, "") ?? "http://127.0.0.1:3200"
		return `${proxyOrigin}/api`
	}
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

/**
 * Development gets MORE headroom than production, not less.
 *
 * It used to get 1.5s against production's 3s, which is backwards: dev compiles
 * routes on demand, the backend restarts on every save, and this endpoint makes
 * four sequential database round trips plus a parallel batch before it answers.
 * Exceeding the budget returns null, and null renders "we could not load your
 * account" — so a slow-but-healthy backend looked like a broken one.
 *
 * dev reached the same 8s independently; the reasoning stays recorded here.
 */
const BOOTSTRAP_FETCH_TIMEOUT_MS = env.NODE_ENV === "development" ? 8_000 : 3_000

/**
 * Slim session read for authenticated layouts. Deduped per request via React.cache.
 * Does not run `/profile/me` side effects.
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
		if (!res.ok) {
			// Silence here is what made this hard to diagnose: the page said it could not
			// load the account and nothing anywhere said why. The cookie is never logged.
			// eslint-disable-next-line no-console -- server-only diagnostic; silence here is what hid this failure
			console.warn(`[session-bootstrap] ${url} responded ${res.status}`)
			return null
		}
		return (await res.json()) as SessionBootstrap
	} catch (error) {
		const reason =
			error instanceof Error && error.name === "TimeoutError"
				? `timed out after ${BOOTSTRAP_FETCH_TIMEOUT_MS}ms`
				: error instanceof Error
					? error.message
					: String(error)
		// eslint-disable-next-line no-console -- server-only diagnostic; silence here is what hid this failure
		console.warn(`[session-bootstrap] ${url} failed: ${reason}`)
		return null
	}
})

import { cache } from "react"

import { type AuthSession } from "@repo/auth"

import { hasLikelyAuthSessionCookie } from "@/core/lib/auth-session-cookie"
import { getCookieHeader } from "@/core/lib/cookie-utils"
import { expireStaleAuthCookiesServer } from "@/core/lib/expire-stale-auth-cookies-server"
import { getServerAuthUrl } from "@/core/lib/server-utils"
import {
	classifySessionHttpResponse,
	unreachableSessionOutcome,
	type SessionFetchOutcome,
} from "@/services/better-auth/lib/session-fetch-outcome"

const SESSION_RETRY_ATTEMPTS = 3
const SESSION_RETRY_DELAY_MS = 250
/** Fail fast when Nest is down instead of hanging on OS TCP timeouts. */
const SESSION_FETCH_TIMEOUT_MS = 1500

export type ProtectedSessionResult =
	| { kind: "authenticated"; session: AuthSession }
	| { kind: "unauthenticated" }
	/** Auth cookie present but API was unreachable (common while `pnpm dev` restarts). */
	| { kind: "recoverable" }

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

async function fetchSessionOnce(cookieHeader: string): Promise<SessionFetchOutcome | "retry"> {
	try {
		const response = await fetch(`${getServerAuthUrl()}/get-session`, {
			headers: {
				"Content-Type": "application/json",
				"cookie": cookieHeader,
			},
			cache: "no-store",
			signal: AbortSignal.timeout(SESSION_FETCH_TIMEOUT_MS),
		})

		const data: unknown = response.ok ? await response.json().catch(() => null) : null
		return classifySessionHttpResponse(response.status, data)
	} catch {
		return "retry"
	}
}

async function fetchSessionOutcome(cookieHeader: string): Promise<SessionFetchOutcome> {
	for (let attempt = 1; attempt <= SESSION_RETRY_ATTEMPTS; attempt++) {
		const result = await fetchSessionOnce(cookieHeader)
		if (result !== "retry") {
			return result
		}
		if (attempt < SESSION_RETRY_ATTEMPTS) {
			await sleep(SESSION_RETRY_DELAY_MS)
		}
	}
	return unreachableSessionOutcome()
}

/**
 * Get current user session from backend.
 *
 * Retries while Nest is restarting so a transient outage does not look like a logout.
 * After retries are exhausted without a definitive auth response, returns null.
 */
export const getSession = cache(async (): Promise<AuthSession | null> => {
	const cookieHeader = await getCookieHeader()
	// Theme/analytics cookies must not trigger auth fetches (and retry storms).
	if (!hasLikelyAuthSessionCookie(cookieHeader)) {
		return null
	}
	const outcome = await fetchSessionOutcome(cookieHeader)
	if (outcome.kind === "authenticated") {
		return outcome.session
	}
	if (outcome.kind === "unauthenticated") {
		await expireStaleAuthCookiesServer()
	}
	return null
})

/**
 * For protected layouts: distinguish logout vs temporary API outage with cookies still present.
 * Stale/invalid session cookies are unauthenticated — never "recoverable".
 */
export const resolveProtectedSession = cache(async (): Promise<ProtectedSessionResult> => {
	const cookieHeader = await getCookieHeader()
	if (!hasLikelyAuthSessionCookie(cookieHeader)) {
		return { kind: "unauthenticated" }
	}

	const outcome = await fetchSessionOutcome(cookieHeader)
	if (outcome.kind === "authenticated") {
		return { kind: "authenticated", session: outcome.session }
	}
	if (outcome.kind === "unreachable") {
		return { kind: "recoverable" }
	}

	// Session is definitively invalid but the browser still sent auth cookies
	// (e.g. stale parent-domain HttpOnly cookies from a previous BETTER_AUTH_COOKIE_DOMAIN).
	// Expire them server-side so the browser drops them and the redirect loop breaks.
	await expireStaleAuthCookiesServer()

	return { kind: "unauthenticated" }
})

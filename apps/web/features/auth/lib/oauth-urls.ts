import { getAppUrl } from "@/core/lib/utils"

/** Post-Google success landing (MFA / session handoff). */
export function getOAuthCallbackUrl() {
	return `${getAppUrl()}/oauth/callback`
}

/** Same-origin relative path only (blocks open redirects). */
export function safeOAuthReturnPath(path: string | null | undefined): string | null {
	if (!path) return null
	const trimmed = path.trim()
	if (!trimmed.startsWith("/")) return null
	if (trimmed.startsWith("//")) return null
	if (trimmed.includes("://")) return null
	return trimmed
}

/**
 * Better Auth redirects here on OAuth failures (`state_mismatch`, etc.)
 * via `onAPIError.errorURL` and optional `errorCallbackURL` on social sign-in.
 *
 * Optional `returnTo` / `next` are used by accounting Google sign-in so failures
 * can return to `/accounting/signin`. Other callers should omit them.
 * Better Auth appends `error=` with `&` when the URL already has a query string.
 */
export function getOAuthErrorUrl(opts?: { returnTo?: string; next?: string }) {
	const url = new URL(`${getAppUrl()}/oauth/error`)
	const returnTo = safeOAuthReturnPath(opts?.returnTo)
	const next = safeOAuthReturnPath(opts?.next)
	if (returnTo) url.searchParams.set("returnTo", returnTo)
	if (next) url.searchParams.set("next", next)
	return url.toString()
}

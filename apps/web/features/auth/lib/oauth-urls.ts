import { getAppUrl } from "@/core/lib/utils"

/** Post-Google success landing (MFA / session handoff). */
export function getOAuthCallbackUrl() {
	return `${getAppUrl()}/oauth/callback`
}

/**
 * Better Auth redirects here on OAuth failures (`state_mismatch`, etc.)
 * via `onAPIError.errorURL` and optional `errorCallbackURL` on social sign-in.
 */
export function getOAuthErrorUrl() {
	return `${getAppUrl()}/oauth/error`
}

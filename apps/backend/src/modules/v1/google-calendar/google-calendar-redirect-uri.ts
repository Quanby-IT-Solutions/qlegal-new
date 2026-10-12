/**
 * Resolution of the Google Calendar OAuth `redirect_uri`.
 *
 * Google compares this value byte-for-byte against the Authorized redirect URIs registered on
 * the OAuth client. A mismatch is rejected at the consent screen with
 * `Error 400: redirect_uri_mismatch`, so our callback never runs and no server-side error fires.
 * Kept here as a pure function so the resolution is testable without the service's DB and
 * googleapis dependencies.
 */

/** Nest serves this at global prefix `api` + version `1` + the controller's own path. */
export const GOOGLE_CALENDAR_CALLBACK_PATH = "/api/v1/integrations/google-calendar/callback"

/**
 * Prefer the explicit per-environment override. The derived fallback drifts between
 * environments: staging resolves `publicAppUrl()` via PUBLIC_APP_URL, while production's compose
 * file does not forward that var and falls through to BETTER_AUTH_URL.
 */
export function resolveGoogleCalendarRedirectUri(opts: {
	override: string | undefined
	publicAppUrl: string
}): string {
	const override = opts.override?.trim()
	if (override) return override
	return `${opts.publicAppUrl.replace(/\/$/, "")}${GOOGLE_CALENDAR_CALLBACK_PATH}`
}

/** True when the resolved redirect URI can only work on a developer machine. */
export function isLoopbackRedirectUri(uri: string): boolean {
	try {
		const host = new URL(uri).hostname
		return host === "localhost" || host === "127.0.0.1" || host === "::1"
	} catch {
		return false
	}
}

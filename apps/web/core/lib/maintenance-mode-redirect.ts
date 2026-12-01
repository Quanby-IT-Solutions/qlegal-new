/**
 * Client-side safety net when the web proxy fails open (status timeout) but the
 * API is already in maintenance: hard-navigate to the dedicated page.
 */

const MAINTENANCE_REDIRECT_BYPASS_PREFIXES = [
	"/maintenance",
	"/admin",
	"/warehouse",
	"/accounting",
	"/sales",
	"/login",
	"/register",
	"/forgot-password",
	"/reset-password",
	"/mfa",
	"/verify-email",
	"/oauth",
	"/sso",
	"/onboarding",
] as const

export const MAINTENANCE_MODE_ERROR_CODE = "MAINTENANCE_MODE"

function isBypassPath(pathname: string): boolean {
	return MAINTENANCE_REDIRECT_BYPASS_PREFIXES.some(
		prefix => pathname === prefix || pathname.startsWith(`${prefix}/`)
	)
}

export function isMaintenanceModeApiError(body: unknown): boolean {
	if (!body || typeof body !== "object") return false
	const error = (body as { error?: unknown }).error
	if (!error || typeof error !== "object") return false
	const details = (error as { details?: unknown }).details
	if (!details || typeof details !== "object") return false
	return (details as { code?: unknown }).code === MAINTENANCE_MODE_ERROR_CODE
}

/** Best-effort browser redirect; never throws. Safe to call from fetch wrappers. */
export function redirectToMaintenancePageIfNeeded(): void {
	if (typeof window === "undefined") return
	try {
		const { pathname } = window.location
		if (isBypassPath(pathname)) return
		window.location.replace("/maintenance")
	} catch {
		// Navigation must never break the caller.
	}
}

/**
 * If this response is a maintenance-mode 503, navigate to `/maintenance` in the
 * browser. Always returns the original response for the caller to consume.
 */
export async function maybeRedirectOnMaintenanceResponse(
	response: Response
): Promise<Response> {
	if (response.status !== 503 || typeof window === "undefined") return response

	try {
		const clone = response.clone()
		const body: unknown = await clone.json()
		if (isMaintenanceModeApiError(body)) {
			redirectToMaintenancePageIfNeeded()
		}
	} catch {
		// Non-JSON / already-consumed bodies: leave the response alone.
	}

	return response
}

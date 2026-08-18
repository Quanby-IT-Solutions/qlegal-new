/** Better Auth session cookies (see `better-auth.session_token` in DevTools). */
const AUTH_SESSION_COOKIE_NAME =
	/^(?:__secure-)?better-auth\.session(?:_token|-token)(?:\.\d+)?$/i
const AUTH_SESSION_DATA_COOKIE_NAME = /^(?:__secure-)?better-auth\.session_data$/i

export function isAuthSessionCookieName(name: string): boolean {
	const normalized = name.trim()
	if (!normalized) return false
	return AUTH_SESSION_COOKIE_NAME.test(normalized) || AUTH_SESSION_DATA_COOKIE_NAME.test(normalized)
}

export function hasLikelyAuthSessionCookie(cookieHeader: string): boolean {
	const header = cookieHeader.trim()
	if (!header) return false
	return header.split(";").some(part => {
		const name = part.trim().split("=")[0]?.trim() ?? ""
		return isAuthSessionCookieName(name)
	})
}

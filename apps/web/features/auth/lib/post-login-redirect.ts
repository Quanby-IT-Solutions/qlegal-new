/** Persists return path across login/register (including guest meeting invite links). */
export const POST_LOGIN_REDIRECT_KEY = "qlegal-post-login-redirect"

/** Same value, readable by server gates (platform entry) after a full navigation. */
export const POST_LOGIN_REDIRECT_COOKIE = "qlegal-post-login-redirect"

const AUTH_GATE_PATHS = [
	"/mfa",
	"/platform-entry",
	"/login",
	"/register",
	"/onboarding",
	"/verify-email",
]

export function sanitizePostLoginRedirect(value: string | null | undefined): string | null {
	if (!value) return null
	const trimmed = value.trim()
	// Invitation tokens are opaque. Decoding the entire local URL would turn
	// an escaped '+' into query-string whitespace when the URL is opened again.
	if (
		(/^\/appointments\/[^/?#]+\/(meeting|lobby|qsign-sign)\?/.test(trimmed) ||
			trimmed.startsWith("/quicksign?")) &&
		!/[\\\r\n\t]/.test(trimmed)
	) {
		return trimmed
	}
	const candidates = [trimmed]
	try {
		const decoded = decodeURIComponent(trimmed)
		if (decoded !== trimmed) candidates.unshift(decoded)
	} catch {
		/* keep the raw value */
	}
	for (const path of candidates) {
		if (path.startsWith("/") && !path.startsWith("//")) return path
	}
	return null
}

/**
 * Deep link created from an ENP or lawyer profile QR or "Chat with me" button.
 * `/consultation?chat=` opens the chat modal on the directory. `/qchat?with=`
 * is the current QChat form; `/messages?with=` still arrives from QR codes already in the wild.
 */
export function isProfileChatReturn(path: string | null | undefined): boolean {
	const safe = sanitizePostLoginRedirect(path)
	if (!safe) return false
	const queryIndex = safe.indexOf("?")
	const pathname = queryIndex === -1 ? safe : safe.slice(0, queryIndex)
	const query = queryIndex === -1 ? "" : safe.slice(queryIndex + 1)
	const params = new URLSearchParams(query)
	if (pathname === "/consultation") return Boolean(params.get("chat")?.trim())
	// `/u/{id}?action=message|book` reopens Message or Book on a public profile after sign-in.
	if (/^\/u\/[^/]+$/.test(pathname)) {
		const action = params.get("action")
		return action === "message" || action === "book"
	}
	// `/messages?with=` is the path printed on QR codes already in circulation.
	if (
		pathname !== "/qchat" &&
		pathname !== "/messages" &&
		!pathname.endsWith("/qchat") &&
		!pathname.endsWith("/messages")
	) {
		return false
	}
	return Boolean(params.get("with")?.trim())
}

function isAuthGatePath(path: string): boolean {
	const pathname = path.split("?")[0] ?? path
	return AUTH_GATE_PATHS.some(gate => pathname === gate || pathname.startsWith(`${gate}/`))
}

function writeRedirectCookie(path: string) {
	if (typeof document === "undefined") return
	document.cookie = `${POST_LOGIN_REDIRECT_COOKIE}=${encodeURIComponent(path)}; Path=/; Max-Age=43200; SameSite=Lax`
}

function clearRedirectCookie() {
	if (typeof document === "undefined") return
	document.cookie = `${POST_LOGIN_REDIRECT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`
}

function readRedirectCookie(): string | null {
	if (typeof document === "undefined") return null
	const prefix = `${POST_LOGIN_REDIRECT_COOKIE}=`
	for (const part of document.cookie.split("; ")) {
		if (!part.startsWith(prefix)) continue
		return sanitizePostLoginRedirect(part.slice(prefix.length))
	}
	return null
}

export function savePostLoginRedirect(path: string) {
	const safe = sanitizePostLoginRedirect(path)
	if (!safe) return
	const existing = peekPostLoginRedirect()
	if (existing && isProfileChatReturn(existing) && isAuthGatePath(safe)) return
	try {
		sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, safe)
	} catch {
		/* private mode / quota */
	}
	writeRedirectCookie(safe)
}

export function consumePostLoginRedirect(): string | null {
	const value = peekPostLoginRedirect()
	try {
		sessionStorage.removeItem(POST_LOGIN_REDIRECT_KEY)
	} catch {
		/* private mode */
	}
	clearRedirectCookie()
	return value
}

/** Read pending redirect without clearing (e.g. OAuth admin Google handoff). */
export function peekPostLoginRedirect(): string | null {
	try {
		const stored = sanitizePostLoginRedirect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY))
		if (stored) return stored
	} catch {
		/* private mode */
	}
	return readRedirectCookie()
}

export function readPostLoginRedirectFromQuery(
	searchParams: URLSearchParams | null | undefined
): string | null {
	const raw = searchParams?.get("redirect")?.trim()
	if (!raw) return null
	if (!raw.startsWith("/")) return null
	if (raw.startsWith("//")) return null
	return raw
}

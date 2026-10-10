const PLATFORM_SESSION_RECOVERY_HEADER = "x-qlegal-auth-recovery"
const PLATFORM_SESSION_MISMATCH_RECOVERY = "platform-session-mismatch"

const KNOWN_AUTH_COOKIE_NAMES = [
	"better-auth.state",
	"better-auth.oauth_state",
	"better-auth.session_token",
	"better-auth.session-token",
	"better-auth.session-token.0",
	"better-auth.session-token.1",
	"better-auth.session-token.2",
	"better-auth.session-token.3",
	"better-auth.session-token.4",
	"better-auth.session_data",
	"better-auth.account_data",
	"better-auth.dont_remember",
	"__Secure-better-auth.state",
	"__Secure-better-auth.oauth_state",
	"__Secure-better-auth.session_token",
	"__Secure-better-auth.session-token",
	"__Secure-better-auth.session-token.0",
	"__Secure-better-auth.session-token.1",
	"__Secure-better-auth.session-token.2",
	"__Secure-better-auth.session-token.3",
	"__Secure-better-auth.session-token.4",
	"__Secure-better-auth.session_data",
	"__Secure-better-auth.account_data",
	"__Secure-better-auth.dont_remember",
] as const

const AUTH_STORAGE_KEYS = [
	"better-auth.message",
	"qlegal-post-login-redirect",
	"ql-oauth-signup-phone",
	"ql-oauth-pending-role",
	"ql-terms-consented",
] as const

let platformSessionRecoveryReloading = false

function cookieDomainVariants(): Array<string | undefined> {
	if (typeof window === "undefined") return [undefined]

	const { hostname } = window.location
	const variants: Array<string | undefined> = [undefined]
	const labels = hostname.split(".")

	if (labels.length >= 2) variants.push(`.${labels.slice(-2).join(".")}`)
	if (labels.length >= 3) variants.push(`.${labels.slice(-3).join(".")}`)

	return [...new Set(variants)]
}

function expireBrowserCookie(name: string, domain?: string, path = "/") {
	if (typeof document === "undefined") return

	let directive = `${name}=; Max-Age=0; path=${path}`
	if (domain) directive += `; domain=${domain}`
	if (window.location.protocol === "https:") directive += "; Secure"
	document.cookie = directive
}

function collectBetterAuthCookieNames(): string[] {
	if (typeof document === "undefined") return []

	const names = new Set<string>(KNOWN_AUTH_COOKIE_NAMES)

	for (const part of document.cookie.split(";")) {
		const name = part.trim().split("=")[0]?.trim()
		if (!name) continue
		if (name.includes("better-auth.")) names.add(name)
	}

	return [...names]
}

function removeStorageKeys(storage: Storage | undefined) {
	if (!storage) return

	for (const key of AUTH_STORAGE_KEYS) storage.removeItem(key)

	for (let index = storage.length - 1; index >= 0; index--) {
		const key = storage.key(index)
		if (!key) continue
		if (key.includes("better-auth")) storage.removeItem(key)
	}
}

export function clearPlatformSessionBrowserState() {
	const domains = cookieDomainVariants()
	const paths = ["/", "/api", "/api/v1", "/api/v1/auth"]

	for (const name of collectBetterAuthCookieNames()) {
		for (const domain of domains) {
			for (const path of paths) {
				expireBrowserCookie(name, domain, path)
			}
		}
	}

	if (typeof window === "undefined") return

	try {
		removeStorageKeys(window.localStorage)
	} catch {
		/* Storage can be blocked in private mode. */
	}

	try {
		removeStorageKeys(window.sessionStorage)
	} catch {
		/* Storage can be blocked in private mode. */
	}
}

export function isPlatformSessionRecoveryResponse(response: Response): boolean {
	return (
		response.headers.get(PLATFORM_SESSION_RECOVERY_HEADER) === PLATFORM_SESSION_MISMATCH_RECOVERY
	)
}

export function handlePlatformSessionRecoveryResponse(
	response: Response,
	options: {
		clearBrowserState?: () => void
		reload?: () => void
	} = {}
): boolean {
	if (!isPlatformSessionRecoveryResponse(response)) return false
	if (platformSessionRecoveryReloading) return true

	platformSessionRecoveryReloading = true
	const clearBrowserState = options.clearBrowserState ?? clearPlatformSessionBrowserState
	clearBrowserState()

	if (typeof window !== "undefined") {
		const reload = options.reload ?? (() => window.location.reload())
		reload()
	}

	return true
}

export function resetPlatformSessionRecoveryForTest() {
	platformSessionRecoveryReloading = false
}

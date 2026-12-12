/**
 * Where to send a user after logout.
 *
 * An account registered through a partner front door (`users.signup_channel`, exposed on
 * `/profile/bootstrap`) goes back to that channel's own sign-in screen, the same one its
 * "Sign in / Sign up" button opens (`/dfa#/auth`, `/prc#/auth`, `/juannotaryo#/auth`).
 * Everyone else goes to the main `/login`.
 *
 * The channel is also remembered in localStorage (not cleared by sign-out) so redirects that
 * happen after the session is already gone, such as session recovery, still pick the right page.
 */

export type LogoutSignupChannel = "juannotaryo" | "prc" | "dfa"

export const REMEMBERED_SIGNUP_CHANNEL_KEY = "qlegal-remembered-signup-channel"

const CHANNEL_AUTH_PATH: Record<LogoutSignupChannel, string> = {
	juannotaryo: "/juannotaryo#/auth",
	prc: "/prc#/auth",
	dfa: "/dfa#/auth",
}

export function normalizeLogoutSignupChannel(value: unknown): LogoutSignupChannel | null {
	if (typeof value !== "string") return null
	const channel = value.trim().toLowerCase()
	return channel === "juannotaryo" || channel === "prc" || channel === "dfa" ? channel : null
}

/** The login page for a channel, or `/login` when untagged. */
export function loginHrefForSignupChannel(channel: unknown): string {
	const normalized = normalizeLogoutSignupChannel(channel)
	return normalized ? CHANNEL_AUTH_PATH[normalized] : "/login"
}

function storage(): Storage | null {
	try {
		return typeof window === "undefined" ? null : window.localStorage
	} catch {
		return null
	}
}

export function readRememberedSignupChannel(): LogoutSignupChannel | null {
	try {
		return normalizeLogoutSignupChannel(storage()?.getItem(REMEMBERED_SIGNUP_CHANNEL_KEY))
	} catch {
		return null
	}
}

/**
 * Record what the server says about the signed-in account. A tagged account is remembered; an
 * untagged one (`null`) forgets an earlier channel, so the next person on this browser is not
 * sent to someone else's channel page. `undefined` (bootstrap not loaded) changes nothing.
 */
export function rememberSignupChannel(channel: unknown): void {
	if (channel === undefined) return
	const normalized = normalizeLogoutSignupChannel(channel)
	try {
		const store = storage()
		if (!store) return
		if (normalized) store.setItem(REMEMBERED_SIGNUP_CHANNEL_KEY, normalized)
		else store.removeItem(REMEMBERED_SIGNUP_CHANNEL_KEY)
	} catch {
		/* private mode / blocked storage */
	}
}

/**
 * Login page to use when signing out. `bootstrapChannel` is the signed-in account's channel from
 * the bootstrap cache, read BEFORE sign-out clears it: a string, `null` (untagged) or `undefined`
 * (not loaded, fall back to the remembered channel).
 */
export function logoutLoginHref(bootstrapChannel: unknown): string {
	if (bootstrapChannel !== undefined) {
		rememberSignupChannel(bootstrapChannel)
		return loginHrefForSignupChannel(bootstrapChannel)
	}
	return loginHrefForSignupChannel(readRememberedSignupChannel())
}

/**
 * Same for a guard that sends an unauthenticated visitor to `/login` or `/login?redirect=...`.
 * The query string (the return path) is kept. Other login pages (warehouse, sales) are unchanged.
 */
export function channelAwareLoginHref(loginHref: string): string {
	const [path, query] = loginHref.split("?", 2)
	if (path !== "/login") return loginHref
	const target = loginHrefForSignupChannel(readRememberedSignupChannel())
	return query ? `${target}?${query}` : target
}

/**
 * The signed-in account's channel from the cached `/profile/bootstrap` payload, or `undefined`
 * when the bootstrap is not cached or predates `signupChannel`. Call before sign-out clears
 * the query cache.
 */
export function signupChannelFromBootstrapCache(
	queryClient: { getQueryCache(): { getAll(): Array<{ queryKey: readonly unknown[]; state: { data: unknown } }> } }
): unknown {
	for (const query of queryClient.getQueryCache().getAll()) {
		if (!JSON.stringify(query.queryKey ?? []).includes("bootstrap")) continue
		const data = query.state.data
		if (!data || typeof data !== "object" || !("signupChannel" in data)) continue
		return (data as { signupChannel: unknown }).signupChannel
	}
	return undefined
}

import { env } from "@/env"

/** Absolute URL on the configured app origin (`NEXT_PUBLIC_APP_URL`). */
export function resolveAppUrl(path = ""): string {
	const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")
	if (!path) return base
	return `${base}${path.startsWith("/") ? path : `/${path}`}`
}

/** Find-an-ENP / book flow — always points at the app env URL, not a relative site path. */
export function findEnpUrl(query?: string): string {
	const path = query ? `/book-appointments?${query}` : "/book-appointments"
	return resolveAppUrl(path)
}

/** Start ENotarization — sign-in when logged out, role home when logged in. */
export function startEnotarizationHref(isLoggedIn: boolean, homeHref: string): string {
	return isLoggedIn ? homeHref : resolveAppUrl("/login")
}

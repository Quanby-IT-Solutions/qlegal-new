import { env } from "@/env"

/** Absolute URL on the configured app origin (`NEXT_PUBLIC_APP_URL`). */
export function resolveAppUrl(path = ""): string {
	const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")
	if (!path) return base
	return `${base}${path.startsWith("/") ? path : `/${path}`}`
}

/**
 * Public structured-data and landing links. `/transactions` is signed-in and
 * disallowed in robots.txt, so the public ItemList points at the notary directory.
 */
export function findEnpUrl(query?: string): string {
	const path = query
		? `/consultation?purpose=notarization&${query}`
		: "/consultation?purpose=notarization"
	return resolveAppUrl(path)
}

/** Prefix `path` with `NEXT_PUBLIC_NOTARIOPH_APP_URL`. `path` may include a query string. */
export function notariophAppUrl(path = ""): string {
	const normalized = !path ? "" : path.startsWith("/") ? path : `/${path}`
	const appUrl = env.NEXT_PUBLIC_NOTARIOPH_APP_URL?.replace(/\/$/, "")
	if (!appUrl) return normalized || "/"
	return `${appUrl}${normalized}`
}

/** Start ENotarization CTAs open the public ENP directory before sign-in. */
export function startEnotarizationHref(): string {
	return notariophAppUrl("/consultation?purpose=notarization")
}

/** Landing header Sign In. */
export function signInHref(): string {
	return notariophAppUrl("/login")
}

/** Landing header Create Free Account. */
export function createAccountHref(): string {
	return notariophAppUrl("/register")
}

/** Explore for ENPs / Explore Quanby Legal for ENPs. */
export function exploreForEnpsHref(): string {
	return notariophAppUrl("/enp-commission-application")
}

/** Explore Business Solutions opens the public business overview. */
export function exploreBusinessSolutionsHref(): string {
	return notariophAppUrl("/business-electronic-notarization")
}

/** Find an ENP Near You opens the same public ENP directory as online notarization. */
export function findEnpNearYouHref(): string {
	return startEnotarizationHref()
}

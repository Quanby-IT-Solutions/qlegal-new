export const ENP_ONBOARDING_PARTNER_COOKIE = "enp_onboarding_partner"
export const ENP_ONBOARDING_PARTNER_LOCKED_COOKIE = "enp_onboarding_partner_locked"

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30

function readCookie(name: string): string | null {
	if (typeof document === "undefined") return null
	const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
	return match?.[1] ? decodeURIComponent(match[1]) : null
}

function writeCookie(name: string, value: string, maxAge = COOKIE_MAX_AGE_SECONDS) {
	if (typeof document === "undefined") return
	document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`
}

export function getStoredOnboardingPartnerSlug(): string | null {
	const slug = readCookie(ENP_ONBOARDING_PARTNER_COOKIE)?.trim()
	return slug || null
}

export function isOnboardingPartnerLocked(): boolean {
	return readCookie(ENP_ONBOARDING_PARTNER_LOCKED_COOKIE) === "1"
}

export function setOnboardingPartnerCookie(slug: string, locked: boolean) {
	const trimmed = slug.trim()
	if (!trimmed) return
	writeCookie(ENP_ONBOARDING_PARTNER_COOKIE, trimmed)
	writeCookie(ENP_ONBOARDING_PARTNER_LOCKED_COOKIE, locked ? "1" : "0")
}

export function clearOnboardingPartnerCookie() {
	writeCookie(ENP_ONBOARDING_PARTNER_COOKIE, "", 0)
	writeCookie(ENP_ONBOARDING_PARTNER_LOCKED_COOKIE, "", 0)
}

export const DEFAULT_ONBOARDING_PARTNER_SLUG = "quanbylegal"

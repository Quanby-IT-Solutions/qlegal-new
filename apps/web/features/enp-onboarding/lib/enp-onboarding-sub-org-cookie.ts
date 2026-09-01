export const ENP_ONBOARDING_SUB_ORG_COOKIE = "enp_onboarding_sub_org"
export const ENP_ONBOARDING_SUB_ORG_LOCKED_COOKIE = "enp_onboarding_sub_org_locked"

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

export function getStoredEnpOnboardingSubOrgId(): string | null {
	const id = readCookie(ENP_ONBOARDING_SUB_ORG_COOKIE)?.trim()
	return id || null
}

export function isEnpOnboardingSubOrgLocked(): boolean {
	return readCookie(ENP_ONBOARDING_SUB_ORG_LOCKED_COOKIE) === "1"
}

export function setEnpOnboardingSubOrgCookie(subOrgId: string, locked: boolean) {
	const trimmed = subOrgId.trim()
	if (!trimmed) return
	writeCookie(ENP_ONBOARDING_SUB_ORG_COOKIE, trimmed)
	writeCookie(ENP_ONBOARDING_SUB_ORG_LOCKED_COOKIE, locked ? "1" : "0")
}

export function clearEnpOnboardingSubOrgCookie() {
	writeCookie(ENP_ONBOARDING_SUB_ORG_COOKIE, "", 0)
	writeCookie(ENP_ONBOARDING_SUB_ORG_LOCKED_COOKIE, "", 0)
}

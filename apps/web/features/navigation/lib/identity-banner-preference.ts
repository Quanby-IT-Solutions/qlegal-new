export const IDENTITY_BANNER_COOKIE = "qlegal_identity_banner"

export function isIdentityBannerHidden(value: string | undefined | null): boolean {
	return value === "hidden"
}

/** Remembers hide/show for later visits and reloads. */
export function persistIdentityBannerHidden(hidden: boolean) {
	if (typeof document === "undefined") return
	const secure = window.location.protocol === "https:" ? "; Secure" : ""
	document.cookie = `${IDENTITY_BANNER_COOKIE}=${hidden ? "hidden" : "shown"}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
	try {
		localStorage.setItem(IDENTITY_BANNER_COOKIE, hidden ? "hidden" : "shown")
	} catch {
		// Storage can be blocked; the cookie still covers the next load.
	}
}

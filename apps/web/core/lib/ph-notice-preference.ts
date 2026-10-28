export const PH_NOTICE_COOKIE = "qlegal_ph_notice"

export function isPhNoticeHidden(value: string | undefined | null): boolean {
	return value === "hidden"
}

/** Remembers hide/show for later visits and reloads. */
export function persistPhNoticeHidden(hidden: boolean) {
	if (typeof document === "undefined") return
	const secure = window.location.protocol === "https:" ? "; Secure" : ""
	document.cookie = `${PH_NOTICE_COOKIE}=${hidden ? "hidden" : "shown"}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
	try {
		localStorage.setItem(PH_NOTICE_COOKIE, hidden ? "hidden" : "shown")
	} catch {
		// Storage can be blocked; the cookie still covers the next load.
	}
}

/**
 * Marks that the visitor chose "Sign out and continue" on a meeting invite that belongs to a
 * different email. While the mark is fresh, the login/register pages finish that sign-out
 * instead of sending a still-signed-in browser straight back to the invite (which would only
 * show the mismatch screen again).
 */
const GUEST_INVITE_ACCOUNT_SWITCH_KEY = "qlegal:guest-invite-account-switch"
const GUEST_INVITE_ACCOUNT_SWITCH_TTL_MS = 10 * 60 * 1000

function storage(): Storage | null {
	if (typeof window === "undefined") return null
	try {
		return window.sessionStorage
	} catch {
		return null
	}
}

export function markGuestInviteAccountSwitch(): void {
	try {
		storage()?.setItem(GUEST_INVITE_ACCOUNT_SWITCH_KEY, String(Date.now()))
	} catch {
		/* private mode / quota */
	}
}

/** True (and clears the mark) when an account switch was requested in the last few minutes. */
export function consumeGuestInviteAccountSwitch(): boolean {
	const s = storage()
	if (!s) return false
	try {
		const raw = s.getItem(GUEST_INVITE_ACCOUNT_SWITCH_KEY)
		s.removeItem(GUEST_INVITE_ACCOUNT_SWITCH_KEY)
		const at = raw ? Number(raw) : Number.NaN
		return Number.isFinite(at) && Date.now() - at <= GUEST_INVITE_ACCOUNT_SWITCH_TTL_MS
	} catch {
		return false
	}
}

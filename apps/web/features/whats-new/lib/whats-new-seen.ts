/**
 * Per-device seen watermark for the What's New menu: the id of the newest entry at the moment
 * the menu was last opened. Same family as `guided-tours/lib/tour-completion.ts` — a glance
 * counts as seen, and losing the flag only means the dot shows once more.
 */
const STORAGE_KEY = "qlegal-whats-new:last-seen"

export function lastSeenWhatsNewId(): string | null {
	if (typeof window === "undefined") return null
	try {
		return localStorage.getItem(STORAGE_KEY)
	} catch {
		// Storage may be blocked; treat as never seen.
		return null
	}
}

export function markWhatsNewSeen(id: string): void {
	if (typeof window === "undefined") return
	try {
		localStorage.setItem(STORAGE_KEY, id)
	} catch {
		// Storage may be blocked; the dot simply shows again next visit.
	}
}

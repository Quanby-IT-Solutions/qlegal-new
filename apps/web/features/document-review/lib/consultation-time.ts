/**
 * The one time a lawyer quotes on a consultation (PAL-88, decided 2026-10-07: the lawyer
 * proposes the slot). Sent as the single entry of `quoteProposedSlots`; the client treats a
 * single offered time as the booked time. Mirrors the mobile quote sheet
 * (`enp_quote_sheet.dart`): seeded from the client's proposal, else the next whole hour, and
 * a time that is not in the future is refused with the same sentence.
 */

export const CONSULTATION_TIME_IN_PAST = "Choose a consultation time in the future."

/** The next whole hour after `now`, as ISO. */
export function nextWholeHourIso(now: Date = new Date()): string {
	const next = new Date(now)
	next.setMinutes(0, 0, 0)
	next.setHours(next.getHours() + 1)
	return next.toISOString()
}

/** The quoted time as ISO, or null when it is empty, unreadable, or not after `now`. */
export function consultationSlotOrNull(iso: string, now: Date = new Date()): string | null {
	const at = new Date(iso)
	if (!iso || Number.isNaN(at.getTime()) || at.getTime() <= now.getTime()) return null
	return at.toISOString()
}

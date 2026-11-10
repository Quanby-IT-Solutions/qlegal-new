/**
 * Asia/Manila calendar helpers shared by the renderers.
 *
 * Pure: an instant in, a calendar value out. Commission validity and ID issue
 * dates compare these strings, so a timestamp still on the previous UTC day
 * can already be the next day in Manila, and the reverse.
 */

/**
 * Whether an ID issue date is after Asia/Manila's calendar day for `now`.
 *
 * Both sides are `YYYY-MM-DD`, so the string comparison is the calendar
 * comparison. `2026-10-30T16:30:00Z` is already `2026-10-31` in Manila.
 */
export function idIssuedOnIsFuture(idIssuedOn: string, now: Date): boolean {
	return idIssuedOn > manilaDate(now)
}

/**
 * Calendar day in Asia/Manila for an instant.
 *
 * `en-CA` formats as `YYYY-MM-DD`, which is the same order the date columns
 * and the string comparison in notary completeness use.
 */
export function manilaDate(now: Date): string {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(now)
}

/**
 * Manila calendar year and month for an ENB entry.
 *
 * Month is 1–12, not zero-padded: the book prints `10`, not `10` with a
 * leading zero, and January is `1`.
 */
export function manilaYearMonth(now: Date): { seriesYear: number; month: number } {
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "2-digit",
	}).formatToParts(now)
	const seriesYear = Number(parts.find(part => part.type === "year")?.value)
	const month = Number(parts.find(part => part.type === "month")?.value)
	return { seriesYear, month }
}

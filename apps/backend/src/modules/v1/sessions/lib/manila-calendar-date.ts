/** Calendar date `YYYY-MM-DD` in Asia/Manila (used for daily liveness and government ID expiry). */
export function manilaCalendarDate(now = new Date()): string {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(now)
}

/** Whole calendar days from `fromYmd` to `toYmd` (negative when `toYmd` is earlier). */
export function calendarDaysBetween(fromYmd: string, toYmd: string): number {
	const from = Date.parse(`${fromYmd}T00:00:00.000Z`)
	const to = Date.parse(`${toYmd}T00:00:00.000Z`)
	return Math.round((to - from) / 86_400_000)
}

export function addCalendarDays(ymd: string, days: number): string {
	const utc = new Date(Date.parse(`${ymd}T00:00:00.000Z`) + days * 86_400_000)
	return utc.toISOString().slice(0, 10)
}

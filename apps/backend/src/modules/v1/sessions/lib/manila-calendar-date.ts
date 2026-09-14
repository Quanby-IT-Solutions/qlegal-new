/** Calendar date `YYYY-MM-DD` in Asia/Manila (used for daily liveness). */
export function manilaCalendarDate(now = new Date()): string {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(now)
}

/** Calendar `YYYY-MM-DD` for a Date in an IANA timezone (same as Find a Notary / open slots). */
export function toDateKeyInZone(date: Date, timeZone: string): string {
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(date)
	const year = parts.find(p => p.type === "year")?.value
	const month = parts.find(p => p.type === "month")?.value
	const day = parts.find(p => p.type === "day")?.value
	if (!year || !month || !day) {
		const y = date.getFullYear()
		const m = String(date.getMonth() + 1).padStart(2, "0")
		const d = String(date.getDate()).padStart(2, "0")
		return `${y}-${m}-${d}`
	}
	return `${year}-${month}-${day}`
}

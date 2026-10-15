const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
]

/** 1 → "1st", 2 → "2nd", 11 → "11th", 22 → "22nd". */
export function ordinalDay(day: number): string {
	const lastTwo = day % 100
	if (lastTwo >= 11 && lastTwo <= 13) return `${day}th`
	const suffix = { 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th"
	return `${day}${suffix}`
}

/** A date as deeds write it: "18th day of August, 2026". */
export function formatDeedDate(date: Date): string {
	return `${ordinalDay(date.getDate())} day of ${MONTHS[date.getMonth()]}, ${date.getFullYear()}`
}

/** Reads "18th day of August, 2026" back into a date, so the calendar can show it. */
export function parseDeedDate(text: string): Date | undefined {
	const match = /^(\d{1,2})(?:st|nd|rd|th)?\s+day\s+of\s+([a-z]+),?\s+(\d{4})$/i.exec(text.trim())
	if (!match) return undefined
	const month = MONTHS.findIndex(name => name.toLowerCase() === match[2]!.toLowerCase())
	if (month < 0) return undefined
	const date = new Date(Number(match[3]), month, Number(match[1]))
	return date.getMonth() === month ? date : undefined
}

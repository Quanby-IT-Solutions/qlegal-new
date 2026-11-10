import { manilaDate } from "./manila-calendar.js"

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
] as const

const MONTHS_SHORT = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
] as const

export type ManilaParts = {
	year: number
	month: number
	day: number
	hour: number
	minute: number
	second: number
}

/** Calendar and clock in Asia/Manila. The date reuses {@link manilaDate}. */
export function manilaParts(instant: Date): ManilaParts {
	const [year, month, day] = manilaDate(instant).split("-").map(Number)
	const parts = new Intl.DateTimeFormat("en-GB", {
		timeZone: "Asia/Manila",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
	}).formatToParts(instant)
	const pick = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find(part => part.type === type)?.value ?? "0")
	return {
		year: year ?? 0,
		month: month ?? 0,
		day: day ?? 0,
		hour: pick("hour"),
		minute: pick("minute"),
		second: pick("second"),
	}
}

/** 1st, 2nd, 3rd, 4th, with 11th–13th staying on "th". */
export function formatOrdinalDay(day: number): string {
	const teen = day % 100
	if (teen >= 11 && teen <= 13) return `${day}th`
	switch (day % 10) {
		case 1:
			return `${day}st`
		case 2:
			return `${day}nd`
		case 3:
			return `${day}rd`
		default:
			return `${day}th`
	}
}

function monthName(month: number): string {
	return MONTHS[month - 1] ?? ""
}

function pad(value: number): string {
	return String(value).padStart(2, "0")
}

/** "28th day of October, 2026" — the phrase that is bold and underlined. */
export function formatManilaSwornDate(instant: Date): string {
	const { year, month, day } = manilaParts(instant)
	return `${formatOrdinalDay(day)} day of ${monthName(month)}, ${year}`
}

/** Manila civil date, "28 October 2026". */
export function formatManilaDate(instant: Date): string {
	const { year, month, day } = manilaParts(instant)
	return `${day} ${monthName(month)} ${year}`
}

/** "28 October 2026 / 00:30:00 (UTC+8:00)". */
export function formatManilaSignedStamp(instant: Date): string {
	const { hour, minute, second } = manilaParts(instant)
	return `${formatManilaDate(instant)} / ${pad(hour)}:${pad(minute)}:${pad(second)} (UTC+8:00)`
}

/**
 * `05.Nov.2026 08.33` — the eDST payment stamp, dd.MMM.yyyy HH.mm.
 *
 * Dots everywhere, including between the hour and the minute, because that is
 * how the reference product prints it; a colon there would be this one line
 * disagreeing with the artifact it is matched to.
 *
 * Shifted into Manila like every other instant the certificate prints, through
 * {@link manilaParts}, so the eDST line and the sworn line can never spell the
 * same zone two ways on one page.
 */
export function formatEdstPaidAt(instant: Date): string {
	const { year, month, day, hour, minute } = manilaParts(instant)
	return `${pad(day)}.${MONTHS_SHORT[month - 1] ?? ""}.${year} ${pad(hour)}.${pad(minute)}`
}

/**
 * A stored calendar date (`YYYY-MM-DD`), not an instant.
 *
 * These columns are already a civil date, so they are not shifted into Manila.
 * `long` is "22 October 2026". `short` is the IBP form "Dec 30, 2028".
 */
export function formatCalendarDate(iso: string, style: "long" | "short" = "long"): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
	if (!match) return iso
	const day = Number(match[3])
	const month = Number(match[2])
	const year = match[1]
	if (style === "short") return `${MONTHS_SHORT[month - 1] ?? ""} ${day}, ${year}`
	return `${day} ${monthName(month)} ${year}`
}

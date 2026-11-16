/** Philippine Standard Time is a fixed UTC+8 (no daylight saving). */
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000

/** Calendar year and month (1–12) of an instant in Philippine time. */
export function manilaYearMonth(date: Date | string): { year: number; month: number } {
	const d = date instanceof Date ? date : new Date(date)
	const shifted = new Date(d.getTime() + MANILA_OFFSET_MS)
	return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1 }
}

/** Monthly notarial book key `YYYY-MM` (Philippine time) for an instant. */
export function manilaBookYearKey(date: Date | string): string {
	const { year, month } = manilaYearMonth(date)
	return `${year}-${String(month).padStart(2, "0")}`
}

/** Today's Manila date as `YYYY-MM-DD`. */
export function manilaTodayKey(now: Date = new Date()): string {
	return new Date(now.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10)
}

/** True when a `YYYY-MM-DD` (or ISO starting with one) is after today in Manila. */
export function isFutureManilaCalendarYmd(value: string, now: Date = new Date()): boolean {
	const key = value.trim().slice(0, 10)
	if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false
	return key > manilaTodayKey(now)
}

export const FUTURE_MANILA_CALENDAR_DATE_ERROR = "This date can't be in the future."

/** UTC instants bounding a Philippine-time calendar month: `[start, end)`. */
export function manilaMonthBounds(year: number, month: number): { start: Date; end: Date } {
	return {
		start: new Date(Date.UTC(year, month - 1, 1) - MANILA_OFFSET_MS),
		end: new Date(Date.UTC(year, month, 1) - MANILA_OFFSET_MS),
	}
}

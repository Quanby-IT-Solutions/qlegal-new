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

/** UTC instants bounding a Philippine-time calendar month: `[start, end)`. */
export function manilaMonthBounds(year: number, month: number): { start: Date; end: Date } {
	return {
		start: new Date(Date.UTC(year, month - 1, 1) - MANILA_OFFSET_MS),
		end: new Date(Date.UTC(year, month, 1) - MANILA_OFFSET_MS),
	}
}

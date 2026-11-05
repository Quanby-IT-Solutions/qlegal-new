import { manilaTodayKey } from "@/core/lib/manila-date-bounds"

const MONTH_KEY_RE = /^(\d{4})-(\d{2})$/

/** Minimum number of calendar months (including the current one) always listed. */
export const DEFAULT_MIN_CALENDAR_MONTHS = 12

/** Current Asia/Manila calendar month as `YYYY-MM`. */
export function currentManilaMonthKey(now: Date = new Date()): string {
	return manilaTodayKey(now).slice(0, 7)
}

export function isMonthKey(value: string): boolean {
	const match = MONTH_KEY_RE.exec(value)
	if (!match) return false
	const month = Number(match[2])
	return month >= 1 && month <= 12
}

export function shiftMonthKey(monthKey: string, delta: number): string {
	const [year = 0, month = 1] = monthKey.split("-").map(Number)
	const index = year * 12 + (month - 1) + delta
	const nextYear = Math.floor(index / 12)
	const nextMonth = (index % 12) + 1
	return `${nextYear}-${String(nextMonth).padStart(2, "0")}`
}

/**
 * Every calendar month (`YYYY-MM`, newest first) from the earliest of `dataMonths` — or
 * `minMonths` back from the current month, whichever is older — through the current
 * Asia/Manila month. Months with no data are included; months after the current one are not.
 */
export function buildCalendarMonthKeys(
	dataMonths: readonly string[] = [],
	options?: { now?: Date; minMonths?: number }
): string[] {
	const current = currentManilaMonthKey(options?.now)
	const minMonths = Math.max(1, options?.minMonths ?? DEFAULT_MIN_CALENDAR_MONTHS)
	let start = shiftMonthKey(current, -(minMonths - 1))
	for (const key of dataMonths) {
		if (isMonthKey(key) && key < start) start = key
	}
	const keys: string[] = []
	for (let cursor = current; cursor >= start; cursor = shiftMonthKey(cursor, -1)) {
		keys.push(cursor)
	}
	return keys
}

import {
	ENP_BUSINESS_HOUR_END,
	ENP_BUSINESS_HOUR_START,
	ENP_OPEN_SLOT_DURATION_MINUTES,
} from "./enp-open-slots.js"

const TIME_RE = /^([01]\d|2[0-3]):(00|30)$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export type EnpOpenAvailabilityMap = Record<string, string[]>

export function defaultBusinessHourTimes(): string[] {
	const times: string[] = []
	for (let hour = ENP_BUSINESS_HOUR_START; hour < ENP_BUSINESS_HOUR_END; hour++) {
		for (let minute = 0; minute < 60; minute += ENP_OPEN_SLOT_DURATION_MINUTES) {
			times.push(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`)
		}
	}
	return times
}

const DEFAULT_WEEKDAY_TIMES = defaultBusinessHourTimes()

/** Parse `YYYY-MM-DD` as a local calendar date (no TZ shift). */
export function parseLocalDateKey(dateKey: string): Date | null {
	if (!DATE_RE.test(dateKey)) return null
	const [y, m, d] = dateKey.split("-").map(Number)
	if (!y || !m || !d) return null
	const date = new Date(y, m - 1, d)
	if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null
	return date
}

export function toLocalDateKey(date: Date): string {
	const y = date.getFullYear()
	const m = String(date.getMonth() + 1).padStart(2, "0")
	const d = String(date.getDate()).padStart(2, "0")
	return `${y}-${m}-${d}`
}

/** Calendar date key for an instant in an IANA timezone (matches open-slot generation). */
export function toDateKeyInTimeZone(date: Date, timeZone: string): string {
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(date)
	const year = parts.find(p => p.type === "year")?.value
	const month = parts.find(p => p.type === "month")?.value
	const day = parts.find(p => p.type === "day")?.value
	if (!year || !month || !day) return toLocalDateKey(date)
	return `${year}-${month}-${day}`
}

export function addLocalDays(date: Date, days: number): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function eachLocalDateKey(fromDate: string, toDate: string): string[] {
	const start = parseLocalDateKey(fromDate)
	const end = parseLocalDateKey(toDate)
	if (!start || !end || end < start) return []
	const keys: string[] = []
	for (let cursor = start; cursor <= end; cursor = addLocalDays(cursor, 1)) {
		keys.push(toLocalDateKey(cursor))
	}
	return keys
}

export function normalizeAvailabilityTimes(times: unknown): string[] {
	if (!Array.isArray(times)) return []
	const unique = new Set<string>()
	for (const value of times) {
		if (typeof value !== "string") continue
		const trimmed = value.trim()
		if (!TIME_RE.test(trimmed)) continue
		unique.add(trimmed)
	}
	return [...unique].toSorted()
}

export function normalizeAvailabilityMap(raw: unknown): EnpOpenAvailabilityMap {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
	const out: EnpOpenAvailabilityMap = {}
	for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
		if (!DATE_RE.test(key)) continue
		if (value === null) continue
		out[key] = normalizeAvailabilityTimes(value)
	}
	return out
}

/** Patch map: `null` clears a date override (blank). Arrays set Open/Off. */
export type EnpOpenAvailabilityPatch = Record<string, string[] | null>

export function normalizeAvailabilityPatch(raw: unknown): EnpOpenAvailabilityPatch {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
	const out: EnpOpenAvailabilityPatch = {}
	for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
		if (!DATE_RE.test(key)) continue
		if (value === null) {
			out[key] = null
			continue
		}
		out[key] = normalizeAvailabilityTimes(value)
	}
	return out
}

/** Default template for a weekday: Mon–Fri business hours, weekends empty. */
export function defaultTimesForWeekday(weekday: number): string[] {
	if (weekday === 0 || weekday === 6) return []
	return [...DEFAULT_WEEKDAY_TIMES]
}

export const ENP_WEEKDAY_KEYS = ["0", "1", "2", "3", "4", "5", "6"] as const

export type EnpWeekdayKey = (typeof ENP_WEEKDAY_KEYS)[number]

/** Weekday `"0"` (Sunday) … `"6"` (Saturday) → open `HH:mm` times. */
export type EnpWeeklyAvailability = Record<EnpWeekdayKey, string[]>

export function defaultWeeklyAvailability(): EnpWeeklyAvailability {
	return Object.fromEntries(
		ENP_WEEKDAY_KEYS.map(key => [key, defaultTimesForWeekday(Number(key))])
	) as EnpWeeklyAvailability
}

/** Null when nothing was saved; missing weekdays in a saved template are closed. */
export function normalizeWeeklyAvailability(raw: unknown): EnpWeeklyAvailability | null {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
	const record = raw as Record<string, unknown>
	return Object.fromEntries(
		ENP_WEEKDAY_KEYS.map(key => [key, normalizeAvailabilityTimes(record[key])])
	) as EnpWeeklyAvailability
}

/**
 * Build the days map for a UI / open-slot window.
 * Explicit date entries (including empty = closed) win.
 * Missing keys are closed — weekly / Mon–Fri defaults do not fill unset dates.
 * (`weekly` is retained for callers but ignored for booking alignment with blank cells.)
 */
export function resolveAvailabilityDaysForRange(input: {
	configured: boolean
	saved: EnpOpenAvailabilityMap
	fromDate: string
	toDate: string
	weekly?: EnpWeeklyAvailability | null
}): EnpOpenAvailabilityMap {
	void input.configured
	void input.weekly
	const days: EnpOpenAvailabilityMap = {}
	for (const dateKey of eachLocalDateKey(input.fromDate, input.toDate)) {
		if (Object.prototype.hasOwnProperty.call(input.saved, dateKey)) {
			days[dateKey] = [...input.saved[dateKey]!]
			continue
		}
		days[dateKey] = []
	}
	return days
}

/** Explicit saved date keys in a window (not expanded from weekly/defaults). */
export function explicitAvailabilityDaysForRange(
	saved: EnpOpenAvailabilityMap,
	fromDate: string,
	toDate: string
): EnpOpenAvailabilityMap {
	const days: EnpOpenAvailabilityMap = {}
	for (const dateKey of eachLocalDateKey(fromDate, toDate)) {
		if (!Object.prototype.hasOwnProperty.call(saved, dateKey)) continue
		days[dateKey] = [...saved[dateKey]!]
	}
	return days
}

/**
 * Availability map for open-slot generation.
 * Only explicit saved dates are open; unset dates in the window are closed.
 */
export function effectiveAvailabilityForOpenSlots(
	saved: EnpOpenAvailabilityMap,
	fromDate: string,
	toDate: string,
	weekly?: EnpWeeklyAvailability | null
): EnpOpenAvailabilityMap {
	return resolveAvailabilityDaysForRange({
		configured: true,
		saved,
		fromDate,
		toDate,
		weekly,
	})
}

export type AvailabilityPurpose = "notarization" | "consultation"

/**
 * Purpose-specific date overrides + weekly fallback.
 * Consultation prefers `consultationOpenAvailabilityJson` when that column has
 * been saved; otherwise it reuses notarization date overrides so existing
 * booking UIs keep working until ENPs set consultation days separately.
 * Weekly: consultation weekly if saved, else notarization weekly.
 */
export function resolveOpenSlotSchedule(input: {
	purpose: AvailabilityPurpose
	openAvailabilityJson: unknown
	weeklyAvailabilityJson: unknown
	consultationWeeklyAvailabilityJson: unknown
	consultationOpenAvailabilityJson?: unknown
}): { openAvailabilityJson: unknown; weeklyAvailabilityJson: unknown } {
	if (input.purpose === "consultation") {
		const consultationDaysConfigured =
			input.consultationOpenAvailabilityJson !== null &&
			input.consultationOpenAvailabilityJson !== undefined
		return {
			openAvailabilityJson: consultationDaysConfigured
				? input.consultationOpenAvailabilityJson
				: input.openAvailabilityJson,
			weeklyAvailabilityJson:
				input.consultationWeeklyAvailabilityJson ?? input.weeklyAvailabilityJson,
		}
	}
	return {
		openAvailabilityJson: input.openAvailabilityJson,
		weeklyAvailabilityJson: input.weeklyAvailabilityJson,
	}
}

export function mergeAvailabilityMaps(
	current: EnpOpenAvailabilityMap,
	patch: EnpOpenAvailabilityPatch | EnpOpenAvailabilityMap
): EnpOpenAvailabilityMap {
	const next = { ...current }
	for (const [dateKey, times] of Object.entries(patch)) {
		if (!DATE_RE.test(dateKey)) continue
		if (times === null) {
			delete next[dateKey]
			continue
		}
		next[dateKey] = normalizeAvailabilityTimes(times)
	}
	return next
}

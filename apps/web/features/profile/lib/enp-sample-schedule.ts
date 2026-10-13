/** ENP weekly availability helpers for profile schedule + Find a Notary date labels. */

import { toDateKeyInZone } from "@/core/lib/to-date-key-in-zone"

export interface EnpAvailabilityTimeSlot {
	/** 24h time label, e.g. "09:00" */
	time: string
	available: boolean
}

export interface EnpAvailabilityDayColumn {
	dateKey: string
	date: Date
	weekdayLabel: string
	dateLabel: string
	slots: EnpAvailabilityTimeSlot[]
}

export type EnpWeekSchedule = Record<string, EnpAvailabilityTimeSlot[]>

/** Default hours for ENPs who never saved a schedule: Mon–Fri 09:00–16:30 starts (ends 17:00). */
export const BUSINESS_HOUR_START_MINUTES = 9 * 60
export const BUSINESS_HOUR_END_MINUTES = 17 * 60
export const SLOT_STEP_MINUTES = 30

/** @deprecated Use EnpAvailabilityTimeSlot */
export type EnpSampleTimeSlot = EnpAvailabilityTimeSlot
/** @deprecated Use EnpAvailabilityDayColumn */
export type EnpSampleDayColumn = EnpAvailabilityDayColumn
/** @deprecated Use EnpWeekSchedule */
export type EnpSampleWeekSchedule = EnpWeekSchedule

function pad2(n: number) {
	return String(n).padStart(2, "0")
}

export function toDateKey(date: Date): string {
	return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function formatWeekdayLabel(date: Date): string {
	return date.toLocaleDateString("en-US", { weekday: "short" })
}

export function formatMonthDayLabel(date: Date): string {
	return `${pad2(date.getMonth() + 1)}/${pad2(date.getDate())}`
}

export function formatFullDateLabel(date: Date): string {
	return date.toLocaleDateString("en-US", {
		weekday: "long",
		month: "long",
		day: "numeric",
		year: "numeric",
	})
}

export function formatWeekRangeLabel(from: Date, days = 7): string {
	const start = startOfLocalDay(from)
	const end = addDays(start, days - 1)
	const sameYear = start.getFullYear() === end.getFullYear()
	const startLabel = start.toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		...(sameYear ? {} : { year: "numeric" }),
	})
	const endLabel = end.toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	})
	return `${startLabel} – ${endLabel}`
}

export function minutesToTimeLabel(totalMinutes: number): string {
	const hours = Math.floor(totalMinutes / 60)
	const minutes = totalMinutes % 60
	return `${pad2(hours)}:${pad2(minutes)}`
}

export function formatTimeAmPm(time24h: string): string {
	const [hourPart, minutePart] = time24h.split(":")
	const hour24 = Number(hourPart)
	const minute = Number(minutePart)
	if (!Number.isFinite(hour24) || !Number.isFinite(minute)) return time24h

	const period = hour24 >= 12 ? "PM" : "AM"
	const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
	return `${hour12}:${pad2(minute)} ${period}`
}

export function defaultBusinessHourTimes(): string[] {
	const times: string[] = []
	for (let m = BUSINESS_HOUR_START_MINUTES; m < BUSINESS_HOUR_END_MINUTES; m += SLOT_STEP_MINUTES) {
		times.push(minutesToTimeLabel(m))
	}
	return times
}

const BUSINESS_HOUR_TIMES = defaultBusinessHourTimes()

/** Every bookable start in a day: 00:00 … 23:30. */
export const ALL_DAY_TIMES: readonly string[] = Array.from(
	{ length: (24 * 60) / SLOT_STEP_MINUTES },
	(_, index) => minutesToTimeLabel(index * SLOT_STEP_MINUTES)
)

/** Default open times for a weekday (0=Sun). Weekends closed; weekdays 9–5. */
export function defaultAvailableTimesForWeekday(weekday: number): string[] {
	if (weekday === 0 || weekday === 6) return []
	return BUSINESS_HOUR_TIMES
}

/** Full-day grid (00:00–23:30); `availableTimes` marks which slots are open. */
export function buildDaySlotTemplate(
	availableTimes: Iterable<string> = []
): EnpAvailabilityTimeSlot[] {
	const available = new Set(availableTimes)
	return ALL_DAY_TIMES.map(time => ({
		time,
		available: available.has(time),
	}))
}

function mergeDaySlots(
	existing: EnpAvailabilityTimeSlot[] | undefined,
	weekday: number
): EnpAvailabilityTimeSlot[] {
	if (!existing?.length) {
		return buildDaySlotTemplate(defaultAvailableTimesForWeekday(weekday))
	}
	const byTime = new Map(existing.map(slot => [slot.time, slot]))
	return ALL_DAY_TIMES.map(time => byTime.get(time) ?? { time, available: false })
}

function startOfLocalDay(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date: Date, days: number): Date {
	const next = startOfLocalDay(date)
	next.setDate(next.getDate() + days)
	return next
}

export function getSampleWeekDates(from = new Date(), days = 7): Date[] {
	const start = startOfLocalDay(from)
	return Array.from({ length: days }, (_, i) => addDays(start, i))
}

export function isSameLocalDay(a: Date, b: Date): boolean {
	return (
		a.getFullYear() === b.getFullYear() &&
		a.getMonth() === b.getMonth() &&
		a.getDate() === b.getDate()
	)
}

export function shiftWeekStart(from: Date, weeks: number): Date {
	return addDays(startOfLocalDay(from), weeks * 7)
}

export function weekdayFromDateKey(dateKey: string): number {
	const [yearPart, monthPart, dayPart] = dateKey.split("-")
	return new Date(Number(yearPart), Number(monthPart) - 1, Number(dayPart)).getDay()
}

export function getSampleWeekColumns(
	schedule: EnpWeekSchedule,
	from = new Date(),
	days = 7
): EnpAvailabilityDayColumn[] {
	return getSampleWeekDates(from, days).map(date => {
		const dateKey = toDateKey(date)
		return {
			dateKey,
			date,
			weekdayLabel: formatWeekdayLabel(date),
			dateLabel: formatMonthDayLabel(date),
			slots: mergeDaySlots(schedule[dateKey], date.getDay()),
		}
	})
}

export function getSampleWeekColumnsForTimeZone(
	schedule: EnpWeekSchedule,
	from: Date,
	days: number,
	timeZone: string
): EnpAvailabilityDayColumn[] {
	return getSampleWeekDates(from, days).map(date => {
		const dateKey = toDateKeyInZone(date, timeZone)
		return {
			dateKey,
			date,
			weekdayLabel: formatWeekdayLabel(date),
			dateLabel: formatMonthDayLabel(date),
			slots: mergeDaySlots(schedule[dateKey], weekdayFromDateKey(dateKey)),
		}
	})
}

export function toggleSampleSlotAvailability(
	schedule: EnpWeekSchedule,
	dateKey: string,
	time: string
): EnpWeekSchedule {
	const daySlots = mergeDaySlots(schedule[dateKey], weekdayFromDateKey(dateKey))
	return {
		...schedule,
		[dateKey]: daySlots.map(slot =>
			slot.time === time ? { ...slot, available: !slot.available } : slot
		),
	}
}

export function getAvailableSlotsForDate(
	schedule: EnpWeekSchedule,
	dateKey: string
): EnpAvailabilityTimeSlot[] {
	return mergeDaySlots(schedule[dateKey], weekdayFromDateKey(dateKey)).filter(
		slot => slot.available
	)
}

export function isSampleDayFullyUnavailable(schedule: EnpWeekSchedule, dateKey: string): boolean {
	const daySlots = mergeDaySlots(schedule[dateKey], weekdayFromDateKey(dateKey))
	return daySlots.length > 0 && daySlots.every(slot => !slot.available)
}

export function setSampleDayFullyUnavailable(
	schedule: EnpWeekSchedule,
	dateKey: string
): EnpWeekSchedule {
	return {
		...schedule,
		[dateKey]: ALL_DAY_TIMES.map(time => ({ time, available: false })),
	}
}

export function restoreDefaultBusinessDayAvailability(
	schedule: EnpWeekSchedule,
	dateKey: string
): EnpWeekSchedule {
	return {
		...schedule,
		[dateKey]: buildDaySlotTemplate(defaultAvailableTimesForWeekday(weekdayFromDateKey(dateKey))),
	}
}

export function availabilityDaysFromSchedule(
	schedule: EnpWeekSchedule,
	dateKeys: string[]
): Record<string, string[]> {
	const days: Record<string, string[]> = {}
	for (const dateKey of dateKeys) {
		days[dateKey] = getAvailableSlotsForDate(schedule, dateKey).map(slot => slot.time)
	}
	return days
}

export function ensureAvailabilityDaysInSchedule(
	schedule: EnpWeekSchedule,
	days: Record<string, string[]>
): EnpWeekSchedule {
	const next = { ...schedule }
	for (const [dateKey, times] of Object.entries(days)) {
		next[dateKey] = buildDaySlotTemplate(times)
	}
	return next
}

export function scheduleFromAvailabilityDays(days: Record<string, string[]>): EnpWeekSchedule {
	return ensureAvailabilityDaysInSchedule({}, days)
}

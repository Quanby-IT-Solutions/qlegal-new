/** Frontend-only sample weekly availability. No API or schema. */

export interface EnpSampleTimeSlot {
	/** 24h time label, e.g. "08:00" */
	time: string
	available: boolean
}

export interface EnpSampleDayColumn {
	/** Local date key YYYY-MM-DD */
	dateKey: string
	date: Date
	weekdayLabel: string
	dateLabel: string
	slots: EnpSampleTimeSlot[]
}

export type EnpSampleWeekSchedule = Record<string, EnpSampleTimeSlot[]>

const SLOT_START_MINUTES = 8 * 60 // 08:00
const SLOT_END_MINUTES = 17 * 60 // 17:00
const SLOT_STEP_MINUTES = 30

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

/** Full readable date for UX context, e.g. "Thursday, October 22, 2026". */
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

/** Convert 24h "08:00" / "14:30" to "8:00 AM" / "2:30 PM". */
export function formatTimeAmPm(time24h: string): string {
	const [hourPart, minutePart] = time24h.split(":")
	const hour24 = Number(hourPart)
	const minute = Number(minutePart)
	if (!Number.isFinite(hour24) || !Number.isFinite(minute)) return time24h

	const period = hour24 >= 12 ? "PM" : "AM"
	const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
	return `${hour12}:${pad2(minute)} ${period}`
}

/** Build the full 30-minute grid for one day (08:00–17:00). */
export function buildDaySlotTemplate(availableTimes: Iterable<string> = []): EnpSampleTimeSlot[] {
	const available = new Set(availableTimes)
	const slots: EnpSampleTimeSlot[] = []
	for (let m = SLOT_START_MINUTES; m <= SLOT_END_MINUTES; m += SLOT_STEP_MINUTES) {
		const time = minutesToTimeLabel(m)
		slots.push({ time, available: available.has(time) })
	}
	return slots
}

function startOfLocalDay(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date: Date, days: number): Date {
	const next = startOfLocalDay(date)
	next.setDate(next.getDate() + days)
	return next
}

/** Sample available windows differ by weekday so the grid looks realistic. */
function sampleAvailableTimesForWeekday(weekday: number): string[] {
	switch (weekday) {
		case 0: // Sun
			return ["08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "14:00", "14:30"]
		case 1: // Mon
			return [
				"08:00",
				"08:30",
				"09:00",
				"09:30",
				"10:00",
				"10:30",
				"13:00",
				"13:30",
				"14:00",
				"15:00",
				"15:30",
			]
		case 2: // Tue
			return ["09:00", "09:30", "10:00", "11:00", "11:30", "14:00", "14:30", "15:00", "16:00"]
		case 3: // Wed
			return ["08:00", "08:30", "09:00", "12:00", "12:30", "13:00", "15:30", "16:00", "16:30"]
		case 4: // Thu
			return ["14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00"]
		case 5: // Fri
			return [
				"08:00",
				"08:30",
				"09:00",
				"09:30",
				"10:00",
				"10:30",
				"11:00",
				"11:30",
				"13:00",
				"13:30",
				"14:00",
				"14:30",
				"15:00",
			]
		case 6: // Sat
			return ["12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00"]
		default:
			return []
	}
}

export function getSampleWeekDates(from = new Date(), days = 7): Date[] {
	const start = startOfLocalDay(from)
	return Array.from({ length: days }, (_, i) => addDays(start, i))
}

export function getSampleWeekSchedule(from = new Date(), days = 7): EnpSampleWeekSchedule {
	const schedule: EnpSampleWeekSchedule = {}
	for (const date of getSampleWeekDates(from, days)) {
		schedule[toDateKey(date)] = buildDaySlotTemplate(sampleAvailableTimesForWeekday(date.getDay()))
	}
	return schedule
}

/** Merge sample days into an existing schedule without wiping prior edits. */
export function ensureSampleDaysInSchedule(
	schedule: EnpSampleWeekSchedule,
	from: Date,
	days = 7
): EnpSampleWeekSchedule {
	const next = { ...schedule }
	for (const date of getSampleWeekDates(from, days)) {
		const key = toDateKey(date)
		if (!next[key]) {
			next[key] = buildDaySlotTemplate(sampleAvailableTimesForWeekday(date.getDay()))
		}
	}
	return next
}

export function isSameLocalDay(a: Date, b: Date): boolean {
	return (
		a.getFullYear() === b.getFullYear() &&
		a.getMonth() === b.getMonth() &&
		a.getDate() === b.getDate()
	)
}

export function getSampleWeekColumns(
	schedule: EnpSampleWeekSchedule,
	from = new Date(),
	days = 7
): EnpSampleDayColumn[] {
	return getSampleWeekDates(from, days).map(date => {
		const dateKey = toDateKey(date)
		return {
			dateKey,
			date,
			weekdayLabel: formatWeekdayLabel(date),
			dateLabel: formatMonthDayLabel(date),
			slots: schedule[dateKey] ?? buildDaySlotTemplate(),
		}
	})
}

/** Toggle one time on a specific date (frontend sample state only). */
export function toggleSampleSlotAvailability(
	schedule: EnpSampleWeekSchedule,
	dateKey: string,
	time: string
): EnpSampleWeekSchedule {
	const daySlots = schedule[dateKey]
	if (!daySlots) return schedule

	return {
		...schedule,
		[dateKey]: daySlots.map(slot =>
			slot.time === time ? { ...slot, available: !slot.available } : slot
		),
	}
}

export function getAvailableSlotsForDate(
	schedule: EnpSampleWeekSchedule,
	dateKey: string
): EnpSampleTimeSlot[] {
	return (schedule[dateKey] ?? []).filter(slot => slot.available)
}

export function countAvailableSlots(schedule: EnpSampleWeekSchedule): number {
	return Object.values(schedule).reduce(
		(sum, day) => sum + day.filter(slot => slot.available).length,
		0
	)
}

export function shiftWeekStart(from: Date, direction: -1 | 1, days = 7): Date {
	return addDays(from, direction * days)
}

export interface EnpSampleAppointment {
	id: string
	dateKey: string
	clientName: string
	initials: string
	time: string
	sessionType: "REN" | "IEN" | "Hybrid"
}

/** Sample booked clients relative to `from` (local dates). Frontend demo only. */
export function getSampleAppointments(from = new Date()): EnpSampleAppointment[] {
	const base = startOfLocalDay(from)
	const specs: Array<{
		offsetDays: number
		clientName: string
		initials: string
		time: string
		sessionType: EnpSampleAppointment["sessionType"]
	}> = [
		{
			offsetDays: 1,
			clientName: "Maria Santos",
			initials: "MS",
			time: "10:00",
			sessionType: "REN",
		},
		{
			offsetDays: 1,
			clientName: "Carlo Mendoza",
			initials: "CM",
			time: "14:30",
			sessionType: "IEN",
		},
		{
			offsetDays: 1,
			clientName: "Sofia Reyes",
			initials: "SR",
			time: "09:00",
			sessionType: "REN",
		},
		{
			offsetDays: 1,
			clientName: "Mark Villanueva",
			initials: "MV",
			time: "16:00",
			sessionType: "Hybrid",
		},
		{
			offsetDays: 3,
			clientName: "James Rivera",
			initials: "JR",
			time: "09:00",
			sessionType: "REN",
		},
		{
			offsetDays: 3,
			clientName: "Elena Cruz",
			initials: "EC",
			time: "11:00",
			sessionType: "IEN",
		},
		{
			offsetDays: 5,
			clientName: "Ana Dela Cruz",
			initials: "AD",
			time: "11:30",
			sessionType: "Hybrid",
		},
		{
			offsetDays: 8,
			clientName: "Patricia Gomez",
			initials: "PG",
			time: "15:00",
			sessionType: "IEN",
		},
		{
			offsetDays: 8,
			clientName: "Luis Navarro",
			initials: "LN",
			time: "13:00",
			sessionType: "REN",
		},
		{
			offsetDays: 8,
			clientName: "Nina Torres",
			initials: "NT",
			time: "10:30",
			sessionType: "REN",
		},
		{
			offsetDays: 8,
			clientName: "Omar Diaz",
			initials: "OD",
			time: "14:00",
			sessionType: "IEN",
		},
		{
			offsetDays: 12,
			clientName: "Grace Lim",
			initials: "GL",
			time: "13:00",
			sessionType: "REN",
		},
	]

	return specs.map((spec, index) => {
		const date = addDays(base, spec.offsetDays)
		return {
			id: `sample-appt-${index + 1}`,
			dateKey: toDateKey(date),
			clientName: spec.clientName,
			initials: spec.initials,
			time: spec.time,
			sessionType: spec.sessionType,
		}
	})
}

export function getSampleAppointmentsForDate(
	appointments: EnpSampleAppointment[],
	dateKey: string
): EnpSampleAppointment[] {
	return appointments.filter(appointment => appointment.dateKey === dateKey)
}

export function getSampleAppointmentDateKeys(appointments: EnpSampleAppointment[]): string[] {
	return [...new Set(appointments.map(appointment => appointment.dateKey))]
}

export function dateHasSampleAppointment(
	appointments: EnpSampleAppointment[],
	date: Date
): boolean {
	const key = toDateKey(date)
	return appointments.some(appointment => appointment.dateKey === key)
}

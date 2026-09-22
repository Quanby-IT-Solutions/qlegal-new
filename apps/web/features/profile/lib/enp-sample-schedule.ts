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

const SLOT_START_MINUTES = 0 // 00:00
const SLOT_END_MINUTES = 23 * 60 + 30 // 23:30 — full 24h day in 30-minute steps
const SLOT_STEP_MINUTES = 30
/** 48 half-hour slots from midnight through 11:30 PM. */
export const SLOTS_PER_DAY =
	Math.floor((SLOT_END_MINUTES - SLOT_START_MINUTES) / SLOT_STEP_MINUTES) + 1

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

/** Build the full 30-minute grid for one day (00:00–23:30, 24/7). */
export function buildDaySlotTemplate(availableTimes: Iterable<string> = []): EnpSampleTimeSlot[] {
	const available = new Set(availableTimes)
	const slots: EnpSampleTimeSlot[] = []
	for (let m = SLOT_START_MINUTES; m <= SLOT_END_MINUTES; m += SLOT_STEP_MINUTES) {
		const time = minutesToTimeLabel(m)
		slots.push({ time, available: available.has(time) })
	}
	return slots
}

/** Keep prior availability toggles while expanding a day to the full 24h grid. */
function mergeDaySlotsWithFullGrid(
	existing: EnpSampleTimeSlot[] | undefined,
	weekday: number
): EnpSampleTimeSlot[] {
	const template = buildDaySlotTemplate(sampleAvailableTimesForWeekday(weekday))
	if (!existing?.length) return template

	const byTime = new Map(existing.map(slot => [slot.time, slot]))
	return template.map(slot => byTime.get(slot.time) ?? slot)
}

function startOfLocalDay(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date: Date, days: number): Date {
	const next = startOfLocalDay(date)
	next.setDate(next.getDate() + days)
	return next
}

/** Sample available windows differ by weekday so the 24/7 grid looks realistic. */
function sampleAvailableTimesForWeekday(weekday: number): string[] {
	switch (weekday) {
		case 0: // Sun — lighter day, afternoon + evening
			return [
				"09:00",
				"09:30",
				"10:00",
				"10:30",
				"11:00",
				"14:00",
				"14:30",
				"15:00",
				"18:00",
				"18:30",
				"19:00",
				"20:00",
			]
		case 1: // Mon — morning, afternoon, late evening
			return [
				"00:30",
				"01:00",
				"07:00",
				"07:30",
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
				"20:00",
				"20:30",
				"21:00",
				"22:00",
			]
		case 2: // Tue
			return [
				"06:00",
				"06:30",
				"09:00",
				"09:30",
				"10:00",
				"11:00",
				"11:30",
				"14:00",
				"14:30",
				"15:00",
				"16:00",
				"19:00",
				"19:30",
				"21:30",
				"22:00",
				"23:00",
			]
		case 3: // Wed
			return [
				"01:00",
				"01:30",
				"08:00",
				"08:30",
				"09:00",
				"12:00",
				"12:30",
				"13:00",
				"15:30",
				"16:00",
				"16:30",
				"17:00",
				"17:30",
				"22:30",
				"23:00",
				"23:30",
			]
		case 4: // Thu — heavy afternoon/evening + overnight
			return [
				"00:00",
				"00:30",
				"02:00",
				"14:00",
				"14:30",
				"15:00",
				"15:30",
				"16:00",
				"16:30",
				"17:00",
				"18:00",
				"18:30",
				"19:00",
				"21:00",
				"21:30",
			]
		case 5: // Fri
			return [
				"05:30",
				"06:00",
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
				"19:30",
				"20:00",
				"22:00",
				"22:30",
			]
		case 6: // Sat
			return [
				"00:00",
				"10:00",
				"10:30",
				"12:00",
				"12:30",
				"13:00",
				"13:30",
				"14:00",
				"14:30",
				"15:00",
				"16:00",
				"20:00",
				"20:30",
				"21:00",
				"23:00",
				"23:30",
			]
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
		next[key] = mergeDaySlotsWithFullGrid(next[key], date.getDay())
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
			slots: mergeDaySlotsWithFullGrid(schedule[dateKey], date.getDay()),
		}
	})
}

/** Toggle one time on a specific date (frontend sample state only). */
export function toggleSampleSlotAvailability(
	schedule: EnpSampleWeekSchedule,
	dateKey: string,
	time: string
): EnpSampleWeekSchedule {
	const [yearPart, monthPart, dayPart] = dateKey.split("-")
	const weekday = new Date(
		Number(yearPart),
		Number(monthPart) - 1,
		Number(dayPart)
	).getDay()
	const daySlots = mergeDaySlotsWithFullGrid(schedule[dateKey], weekday)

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
	const [yearPart, monthPart, dayPart] = dateKey.split("-")
	const weekday = new Date(
		Number(yearPart),
		Number(monthPart) - 1,
		Number(dayPart)
	).getDay()
	return mergeDaySlotsWithFullGrid(schedule[dateKey], weekday).filter(slot => slot.available)
}

function weekdayFromDateKey(dateKey: string): number {
	const [yearPart, monthPart, dayPart] = dateKey.split("-")
	return new Date(Number(yearPart), Number(monthPart) - 1, Number(dayPart)).getDay()
}

/** True when every slot on the day is marked unavailable. */
export function isSampleDayFullyUnavailable(
	schedule: EnpSampleWeekSchedule,
	dateKey: string
): boolean {
	const daySlots = mergeDaySlotsWithFullGrid(schedule[dateKey], weekdayFromDateKey(dateKey))
	return daySlots.length > 0 && daySlots.every(slot => !slot.available)
}

/** Mark every slot on a day as unavailable (frontend sample only). */
export function setSampleDayFullyUnavailable(
	schedule: EnpSampleWeekSchedule,
	dateKey: string
): EnpSampleWeekSchedule {
	const daySlots = mergeDaySlotsWithFullGrid(schedule[dateKey], weekdayFromDateKey(dateKey))
	return {
		...schedule,
		[dateKey]: daySlots.map(slot => ({ ...slot, available: false })),
	}
}

/** Restore a day to default Mon–Fri 09:00–17:00 (weekends empty). */
export function restoreDefaultBusinessDayAvailability(
	schedule: EnpSampleWeekSchedule,
	dateKey: string
): EnpSampleWeekSchedule {
	const weekday = weekdayFromDateKey(dateKey)
	const times =
		weekday === 0 || weekday === 6
			? []
			: Array.from({ length: 16 }, (_, i) => {
					const total = 9 * 60 + i * 30
					const hours = Math.floor(total / 60)
					const minutes = total % 60
					return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
				})
	return {
		...schedule,
		[dateKey]: buildDaySlotTemplate(times),
	}
}

/** Convert API availability days → local week schedule grid. */
export function scheduleFromAvailabilityDays(
	days: Record<string, string[]>
): EnpSampleWeekSchedule {
	const schedule: EnpSampleWeekSchedule = {}
	for (const [dateKey, times] of Object.entries(days)) {
		schedule[dateKey] = buildDaySlotTemplate(times)
	}
	return schedule
}

/** Extract available HH:mm times for the given date keys from a local schedule. */
export function availabilityDaysFromSchedule(
	schedule: EnpSampleWeekSchedule,
	dateKeys: string[]
): Record<string, string[]> {
	const days: Record<string, string[]> = {}
	for (const dateKey of dateKeys) {
		days[dateKey] = getAvailableSlotsForDate(schedule, dateKey).map(slot => slot.time)
	}
	return days
}

/** Merge API days into an existing schedule without wiping prior edits outside the window. */
export function ensureAvailabilityDaysInSchedule(
	schedule: EnpSampleWeekSchedule,
	days: Record<string, string[]>
): EnpSampleWeekSchedule {
	const next = { ...schedule }
	for (const [dateKey, times] of Object.entries(days)) {
		next[dateKey] = buildDaySlotTemplate(times)
	}
	return next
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
			offsetDays: 0,
			clientName: "Sofia Reyes",
			initials: "SR",
			time: "09:00",
			sessionType: "REN",
		},
		{
			offsetDays: 0,
			clientName: "Mark Villanueva",
			initials: "MV",
			time: "13:00",
			sessionType: "Hybrid",
		},
		{
			offsetDays: 0,
			clientName: "Troy Aguilar",
			initials: "TA",
			time: "22:00",
			sessionType: "IEN",
		},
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
			clientName: "Lena Ortiz",
			initials: "LO",
			time: "01:00",
			sessionType: "REN",
		},
		{
			offsetDays: 2,
			clientName: "James Rivera",
			initials: "JR",
			time: "09:00",
			sessionType: "REN",
		},
		{
			offsetDays: 2,
			clientName: "Elena Cruz",
			initials: "EC",
			time: "11:00",
			sessionType: "IEN",
		},
		{
			offsetDays: 2,
			clientName: "Sam Patel",
			initials: "SP",
			time: "23:00",
			sessionType: "Hybrid",
		},
		{
			offsetDays: 3,
			clientName: "Ana Dela Cruz",
			initials: "AD",
			time: "11:30",
			sessionType: "Hybrid",
		},
		{
			offsetDays: 3,
			clientName: "Quinn Harper",
			initials: "QH",
			time: "03:30",
			sessionType: "REN",
		},
		{
			offsetDays: 4,
			clientName: "Patricia Gomez",
			initials: "PG",
			time: "15:00",
			sessionType: "IEN",
		},
		{
			offsetDays: 4,
			clientName: "Yuki Nakamura",
			initials: "YN",
			time: "21:00",
			sessionType: "REN",
		},
		{
			offsetDays: 5,
			clientName: "Luis Navarro",
			initials: "LN",
			time: "13:00",
			sessionType: "REN",
		},
		{
			offsetDays: 5,
			clientName: "Nina Torres",
			initials: "NT",
			time: "10:30",
			sessionType: "REN",
		},
		{
			offsetDays: 5,
			clientName: "Owen Blake",
			initials: "OB",
			time: "00:00",
			sessionType: "IEN",
		},
		{
			offsetDays: 7,
			clientName: "Omar Diaz",
			initials: "OD",
			time: "14:00",
			sessionType: "IEN",
		},
		{
			offsetDays: 7,
			clientName: "Priya Shah",
			initials: "PS",
			time: "06:00",
			sessionType: "Hybrid",
		},
		{
			offsetDays: 8,
			clientName: "Grace Lim",
			initials: "GL",
			time: "13:00",
			sessionType: "REN",
		},
		{
			offsetDays: 8,
			clientName: "Hugo Mendes",
			initials: "HM",
			time: "19:30",
			sessionType: "IEN",
		},
		{
			offsetDays: 9,
			clientName: "Hannah Park",
			initials: "HP",
			time: "09:30",
			sessionType: "REN",
		},
		{
			offsetDays: 9,
			clientName: "Iris Chen",
			initials: "IC",
			time: "23:30",
			sessionType: "REN",
		},
		{
			offsetDays: 10,
			clientName: "Diego Alvarez",
			initials: "DA",
			time: "10:00",
			sessionType: "Hybrid",
		},
		{
			offsetDays: 10,
			clientName: "Rachel Tan",
			initials: "RT",
			time: "15:30",
			sessionType: "IEN",
		},
		{
			offsetDays: 11,
			clientName: "Kevin Brooks",
			initials: "KB",
			time: "08:30",
			sessionType: "REN",
		},
		{
			offsetDays: 11,
			clientName: "Tara Singh",
			initials: "TS",
			time: "02:00",
			sessionType: "IEN",
		},
		{
			offsetDays: 12,
			clientName: "Isabel Cruz",
			initials: "IC",
			time: "11:00",
			sessionType: "IEN",
		},
		{
			offsetDays: 13,
			clientName: "Noah Kim",
			initials: "NK",
			time: "14:00",
			sessionType: "REN",
		},
		{
			offsetDays: 13,
			clientName: "Zoe Martins",
			initials: "ZM",
			time: "20:00",
			sessionType: "Hybrid",
		},
		{
			offsetDays: 14,
			clientName: "Maya Santos",
			initials: "MS",
			time: "09:00",
			sessionType: "Hybrid",
		},
		{
			offsetDays: 14,
			clientName: "Felix Ong",
			initials: "FO",
			time: "16:00",
			sessionType: "IEN",
		},
		{
			offsetDays: 15,
			clientName: "Clara Vega",
			initials: "CV",
			time: "10:30",
			sessionType: "REN",
		},
		{
			offsetDays: 16,
			clientName: "Ben Torres",
			initials: "BT",
			time: "13:30",
			sessionType: "IEN",
		},
		{
			offsetDays: 16,
			clientName: "Ava Romano",
			initials: "AR",
			time: "01:30",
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

export function getSampleAppointmentForSlot(
	appointments: EnpSampleAppointment[],
	dateKey: string,
	time: string
): EnpSampleAppointment | undefined {
	return appointments.find(
		appointment => appointment.dateKey === dateKey && appointment.time === time
	)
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

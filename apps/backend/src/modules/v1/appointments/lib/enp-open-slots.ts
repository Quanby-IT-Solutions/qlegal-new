/** Fixed open-slot length for firm offline scheduling. */
export const ENP_OPEN_SLOT_DURATION_MINUTES = 30 as const

/** Starter weekday hours used only for ENPs who have not saved a schedule (saved schedules may span 24h). */
export const ENP_BUSINESS_HOUR_START = 9 as const
export const ENP_BUSINESS_HOUR_END = 17 as const

export const ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE = "Asia/Manila" as const

/** Max booking horizon for open-slot listing. */
export const ENP_OPEN_SLOTS_MAX_DAYS = 14 as const

export type BusyPeriod = { start: string; end: string }

export type NotarizationSessionMode = "remote" | "in_person" | "hybrid"

/** Existing calendar reservation used to hide overlapping open slots. */
export type BookedHold = {
	start: string
	holdMinutes: number
	/**
	 * Consultation holds are closed: a booking that ends at 11:30 also blocks a start at 11:30.
	 * Other reservations stay half-open so a meeting can begin when the previous one ends.
	 */
	inclusiveEnd?: boolean
	/**
	 * Notarization holds carry the booking mode so REN/video stays on its own lane.
	 * IEN may overlap other IEN and video; consultation holds omit this and block every lane.
	 */
	sessionMode?: NotarizationSessionMode | null
}

/** Video lane shares remote + hybrid; in-person is tracked separately (and does not hard-block). */
export function notarizationScheduleLane(
	sessionMode: NotarizationSessionMode | null | undefined
): "in_person" | "video" | null {
	if (sessionMode === "in_person") return "in_person"
	if (sessionMode === "remote" || sessionMode === "hybrid") return "video"
	return null
}

export function sameNotarizationScheduleLane(
	left: NotarizationSessionMode | null | undefined,
	right: NotarizationSessionMode | null | undefined
): boolean {
	const leftLane = notarizationScheduleLane(left)
	const rightLane = notarizationScheduleLane(right)
	return leftLane !== null && leftLane === rightLane
}

/**
 * Consultation (no mode) blocks all lanes.
 * IEN never hard-blocks / is never hard-blocked by notarization holds (IEN↔IEN and IEN↔REN allowed).
 * Video (REN/hybrid) only conflicts with other video holds.
 */
export function holdAppliesToNotarizationLane(
	hold: BookedHold,
	sessionMode: NotarizationSessionMode
): boolean {
	if (!hold.sessionMode) return true
	if (sessionMode === "in_person" || hold.sessionMode === "in_person") return false
	return sameNotarizationScheduleLane(hold.sessionMode, sessionMode)
}

export function filterBookedHoldsForNotarizationLane(
	holds: readonly BookedHold[],
	sessionMode: NotarizationSessionMode
): BookedHold[] {
	return holds.filter(hold => holdAppliesToNotarizationLane(hold, sessionMode))
}

const WEEKDAY_SHORT = new Set(["Mon", "Tue", "Wed", "Thu", "Fri"])

/** Return a usable IANA zone; invalid/empty values fall back to Manila. */
export function resolveEnpOpenSlotsTimeZone(timeZone?: string | null): string {
	const candidate = timeZone?.trim() || ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE
	try {
		// Throws RangeError for empty / unknown IANA names.
		new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(0)
		return candidate
	} catch {
		return ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE
	}
}

function zonedParts(
	instantMs: number,
	timeZone: string
): { weekday: string; hour: number; minute: number } {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: resolveEnpOpenSlotsTimeZone(timeZone),
		weekday: "short",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).formatToParts(new Date(instantMs))

	const map = Object.fromEntries(parts.map(p => [p.type, p.value])) as Record<string, string>
	return {
		weekday: map.weekday ?? "",
		hour: Number(map.hour),
		minute: Number(map.minute),
	}
}

/** True when two reservations cannot share the calendar. */
export function calendarHoldsConflict(
	left: { startMs: number; holdMinutes: number; inclusiveEnd: boolean },
	right: { startMs: number; holdMinutes: number; inclusiveEnd: boolean }
): boolean {
	const leftEnd = left.startMs + left.holdMinutes * 60_000
	const rightEnd = right.startMs + right.holdMinutes * 60_000
	if (left.inclusiveEnd && right.inclusiveEnd) {
		return left.startMs <= rightEnd && right.startMs <= leftEnd
	}
	if (!left.inclusiveEnd && right.inclusiveEnd) {
		const overlaps = left.startMs < rightEnd && right.startMs < leftEnd
		return overlaps || left.startMs === rightEnd
	}
	return left.startMs < rightEnd && right.startMs < leftEnd
}

/** True when a notarization candidate overlaps any existing hold (half-open candidate). */
export function notarizationSlotConflicts(input: {
	starts: readonly string[]
	holdMinutes: number
	bookedHolds: readonly BookedHold[]
	/** When set, only same-lane notarization holds (plus consultation) are considered. */
	sessionMode?: NotarizationSessionMode
}): boolean {
	const holdMinutes = input.holdMinutes > 0 ? input.holdMinutes : 60
	const bookedHolds = input.sessionMode
		? filterBookedHoldsForNotarizationLane(input.bookedHolds, input.sessionMode)
		: input.bookedHolds
	for (const start of input.starts) {
		const startMs = Date.parse(start)
		if (!Number.isFinite(startMs)) continue
		const candidate = { startMs, holdMinutes, inclusiveEnd: false }
		for (const hold of bookedHolds) {
			const holdStartMs = Date.parse(hold.start)
			if (!Number.isFinite(holdStartMs) || hold.holdMinutes <= 0) continue
			if (
				calendarHoldsConflict(candidate, {
					startMs: holdStartMs,
					holdMinutes: hold.holdMinutes,
					inclusiveEnd: hold.inclusiveEnd === true,
				})
			) {
				return true
			}
		}
	}
	return false
}

function localSlotStamp(
	instantMs: number,
	timeZone: string
): { dateKey: string; time: string } | null {
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).formatToParts(new Date(instantMs))
	const map = Object.fromEntries(parts.map(part => [part.type, part.value])) as Record<
		string,
		string
	>
	if (
		!map.year ||
		!map.month ||
		!map.day ||
		map.hour === null ||
		map.hour === undefined ||
		map.minute === null ||
		map.minute === undefined
	)
		return null
	return {
		dateKey: `${map.year}-${map.month}-${map.day}`,
		time: `${map.hour.padStart(2, "0")}:${map.minute.padStart(2, "0")}`,
	}
}

function overlapsBusy(slotStartMs: number, slotEndMs: number, busy: BusyPeriod[]): boolean {
	return busy.some(period => {
		const busyStart = Date.parse(period.start)
		const busyEnd = Date.parse(period.end)
		if (!Number.isFinite(busyStart) || !Number.isFinite(busyEnd)) return false
		return slotStartMs < busyEnd && slotEndMs > busyStart
	})
}

/**
 * Generate weekday open slots between `fromMs` and `toMs` (exclusive end),
 * subtracting busy intervals and already-booked appointment starts.
 *
 * When `availableByDate` is provided (ENP configured a schedule), only those
 * local date/time pairs are bookable — empty sets mean the day is closed.
 * When omitted/null, fall back to Mon–Fri business hours.
 */
export function generateEnpOpenSlots(input: {
	fromMs: number
	toMs: number
	nowMs?: number
	timeZone?: string
	slotDurationMinutes?: number
	/**
	 * How long a generated start occupies. Defaults to the grid step.
	 * Consultation listings keep a 30-minute step and pass a 60-minute hold.
	 */
	candidateHoldMinutes?: number
	/** When true, the candidate's own end time cannot be another start. */
	candidateInclusiveEnd?: boolean
	busy?: BusyPeriod[]
	/** Existing appointment start times to exclude (ISO). */
	bookedStarts?: string[]
	/** Reservations that block more than the exact start, such as a 1-hour consultation. */
	bookedHolds?: BookedHold[]
	/**
	 * ENP-saved availability keyed by local `YYYY-MM-DD` → `HH:mm` times.
	 * Pass `null`/`undefined` to use default Mon–Fri business hours.
	 */
	availableByDate?: Record<string, ReadonlySet<string> | readonly string[]> | null
}): string[] {
	const nowMs = input.nowMs ?? Date.now()
	const timeZone = resolveEnpOpenSlotsTimeZone(input.timeZone)
	const stepMinutes = input.slotDurationMinutes ?? ENP_OPEN_SLOT_DURATION_MINUTES
	const stepMs = stepMinutes * 60_000
	const occupancyMinutes = input.candidateHoldMinutes ?? stepMinutes
	const occupancyMs = occupancyMinutes * 60_000
	const candidateInclusiveEnd = input.candidateInclusiveEnd === true
	const busy = input.busy ?? []
	const bookedStarts = new Set(
		(input.bookedStarts ?? []).map(iso => Date.parse(iso)).filter(ms => Number.isFinite(ms))
	)
	const bookedHolds = (input.bookedHolds ?? []).flatMap(hold => {
		const startMs = Date.parse(hold.start)
		if (!Number.isFinite(startMs) || hold.holdMinutes <= 0) return []
		return [
			{
				startMs,
				holdMinutes: hold.holdMinutes,
				inclusiveEnd: hold.inclusiveEnd === true,
			},
		]
	})

	const useCustom = input.availableByDate !== null && input.availableByDate !== undefined
	const availableLookup = useCustom
		? new Map(
				Object.entries(input.availableByDate!).map(([dateKey, times]) => [
					dateKey,
					times instanceof Set ? times : new Set(times),
				])
			)
		: null

	/** Align to the 30-minute grid. Occupancy can be longer than the step. */
	const startAligned = Math.ceil(Math.max(input.fromMs, nowMs) / stepMs) * stepMs
	const slots: string[] = []

	for (let t = startAligned; t + occupancyMs <= input.toMs; t += stepMs) {
		if (t < nowMs) continue
		const parts = zonedParts(t, timeZone)

		if (availableLookup) {
			const dateKeyParts = new Intl.DateTimeFormat("en-CA", {
				timeZone,
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
			}).formatToParts(new Date(t))
			const map = Object.fromEntries(dateKeyParts.map(p => [p.type, p.value])) as Record<
				string,
				string
			>
			const dateKey =
				map.year && map.month && map.day ? `${map.year}-${map.month}-${map.day}` : null
			if (!dateKey) continue
			const allowed = availableLookup.get(dateKey)
			if (!allowed || allowed.size === 0) continue
			const time = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`
			if (!allowed.has(time)) continue
		} else {
			if (!WEEKDAY_SHORT.has(parts.weekday)) continue
			if (parts.hour < ENP_BUSINESS_HOUR_START || parts.hour >= ENP_BUSINESS_HOUR_END) continue
			if (
				parts.hour === ENP_BUSINESS_HOUR_END - 1 &&
				parts.minute > 0 &&
				occupancyMs > 30 * 60_000
			) {
				continue
			}
			/** Slot must finish by end of business day in local hour terms. */
			const endParts = zonedParts(t + occupancyMs - 1, timeZone)
			if (endParts.hour >= ENP_BUSINESS_HOUR_END && endParts.weekday === parts.weekday) continue
		}

		if (availableLookup && occupancyMinutes > stepMinutes) {
			let fitsSchedule = true
			for (let offset = stepMs; offset < occupancyMs; offset += stepMs) {
				const mark = localSlotStamp(t + offset, timeZone)
				const allowed = mark ? availableLookup.get(mark.dateKey) : undefined
				if (!mark || !allowed?.has(mark.time)) {
					fitsSchedule = false
					break
				}
			}
			if (!fitsSchedule) continue
		}

		if (bookedStarts.has(t)) continue
		const candidate = {
			startMs: t,
			holdMinutes: occupancyMinutes,
			inclusiveEnd: candidateInclusiveEnd,
		}
		if (bookedHolds.some(hold => calendarHoldsConflict(candidate, hold))) continue
		if (overlapsBusy(t, t + occupancyMs, busy)) continue

		slots.push(new Date(t).toISOString())
	}

	return slots
}

export function resolveOpenSlotsWindow(input: { from?: string; to?: string; nowMs?: number }): {
	fromMs: number
	toMs: number
} {
	const nowMs = input.nowMs ?? Date.now()
	const fromMs = input.from ? Date.parse(input.from) : nowMs
	const maxTo = fromMs + ENP_OPEN_SLOTS_MAX_DAYS * 24 * 60 * 60_000
	let toMs = input.to ? Date.parse(input.to) : maxTo
	if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
		return { fromMs: nowMs, toMs: nowMs + ENP_OPEN_SLOTS_MAX_DAYS * 24 * 60 * 60_000 }
	}
	if (toMs <= fromMs) toMs = maxTo
	if (toMs > maxTo) toMs = maxTo
	return { fromMs, toMs }
}

/** Fixed open-slot length for firm offline scheduling. */
export const ENP_OPEN_SLOT_DURATION_MINUTES = 30 as const

/** Starter weekday hours used only for ENPs who have not saved a schedule (saved schedules may span 24h). */
export const ENP_BUSINESS_HOUR_START = 9 as const
export const ENP_BUSINESS_HOUR_END = 17 as const

export const ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE = "Asia/Manila" as const

/** Max booking horizon for open-slot listing. */
export const ENP_OPEN_SLOTS_MAX_DAYS = 14 as const

export type BusyPeriod = { start: string; end: string }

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

/** A booking or pending request that holds a lawyer's time from `start` for its length. */
export type HeldBooking = { start: string | Date; durationMinutes: number | null | undefined }

/**
 * The time each booking holds, as busy intervals. A booking without a length yet
 * (a notarization request before its quote) holds one open slot, as it always did.
 */
export function heldPeriods(bookings: readonly HeldBooking[]): BusyPeriod[] {
	return bookings.flatMap(booking => {
		const startMs =
			booking.start instanceof Date ? booking.start.getTime() : Date.parse(booking.start)
		if (!Number.isFinite(startMs)) return []
		const minutes =
			typeof booking.durationMinutes === "number" && booking.durationMinutes > 0
				? booking.durationMinutes
				: ENP_OPEN_SLOT_DURATION_MINUTES
		return [
			{
				start: new Date(startMs).toISOString(),
				end: new Date(startMs + minutes * 60_000).toISOString(),
			},
		]
	})
}

/** The first of `spans` that overlaps anything in `held`, or null when every span is free. */
export function firstHeldClash(
	spans: readonly BusyPeriod[],
	held: readonly BusyPeriod[]
): BusyPeriod | null {
	for (const span of spans) {
		const startMs = Date.parse(span.start)
		const endMs = Date.parse(span.end)
		if (overlapsBusy(startMs, endMs, held)) return span
	}
	return null
}

function overlapsBusy(
	slotStartMs: number,
	slotEndMs: number,
	busy: readonly BusyPeriod[]
): boolean {
	return busy.some(period => {
		const busyStart = Date.parse(period.start)
		const busyEnd = Date.parse(period.end)
		if (!Number.isFinite(busyStart) || !Number.isFinite(busyEnd)) return false
		return slotStartMs < busyEnd && slotEndMs > busyStart
	})
}

/**
 * Generate weekday open slots between `fromMs` and `toMs` (exclusive end),
 * subtracting busy intervals. Bookings and pending requests arrive here as busy
 * intervals too (`heldPeriods`), so a booking blocks its whole length, not only its start.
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
	busy?: BusyPeriod[]
	/**
	 * ENP-saved availability keyed by local `YYYY-MM-DD` → `HH:mm` times.
	 * Pass `null`/`undefined` to use default Mon–Fri business hours.
	 */
	availableByDate?: Record<string, ReadonlySet<string> | readonly string[]> | null
}): string[] {
	const nowMs = input.nowMs ?? Date.now()
	const timeZone = resolveEnpOpenSlotsTimeZone(input.timeZone)
	const durationMs = (input.slotDurationMinutes ?? ENP_OPEN_SLOT_DURATION_MINUTES) * 60_000
	const busy = input.busy ?? []

	const useCustom = input.availableByDate != null
	const availableLookup = useCustom
		? new Map(
				Object.entries(input.availableByDate!).map(([dateKey, times]) => [
					dateKey,
					times instanceof Set ? times : new Set(times),
				])
			)
		: null

	const stepMs = durationMs
	/** Align to slot grid on the UTC timeline (good enough for 30-min steps). */
	const startAligned = Math.ceil(Math.max(input.fromMs, nowMs) / stepMs) * stepMs
	const slots: string[] = []

	for (let t = startAligned; t + durationMs <= input.toMs; t += stepMs) {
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
				durationMs > 30 * 60_000
			) {
				continue
			}
			/** Slot must finish by end of business day in local hour terms. */
			const endParts = zonedParts(t + durationMs - 1, timeZone)
			if (endParts.hour >= ENP_BUSINESS_HOUR_END && endParts.weekday === parts.weekday) continue
		}

		if (overlapsBusy(t, t + durationMs, busy)) continue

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

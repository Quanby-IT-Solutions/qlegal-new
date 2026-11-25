import {
	ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE,
	filterBookedHoldsForNotarizationLane,
	type BookedHold,
	type BusyPeriod,
	type NotarizationSessionMode,
} from "./enp-open-slots"

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

/** Manila has no DST — a calendar day is always exactly 24 hours. */
const MANILA_DAY_MS = 24 * 60 * 60 * 1000

export type BusyHoldInterval = { start: string; end: string }

/** Inclusive Manila calendar day → half-open UTC ms window `[from, to)`. */
export function manilaDateKeyWindowMs(dateKey: string): { fromMs: number; toMs: number } | null {
	if (!DATE_KEY_RE.test(dateKey)) return null
	const fromMs = Date.parse(`${dateKey}T00:00:00+08:00`)
	if (!Number.isFinite(fromMs)) return null
	return { fromMs, toMs: fromMs + MANILA_DAY_MS }
}

function clipInterval(
	startMs: number,
	endMs: number,
	fromMs: number,
	toMs: number
): { startMs: number; endMs: number } | null {
	const clippedStart = Math.max(startMs, fromMs)
	const clippedEnd = Math.min(endMs, toMs)
	if (!(clippedStart < clippedEnd)) return null
	return { startMs: clippedStart, endMs: clippedEnd }
}

function mergeIntervals(
	intervals: Array<{ startMs: number; endMs: number }>
): Array<{ startMs: number; endMs: number }> {
	if (intervals.length === 0) return []
	const sorted = intervals.toSorted((a, b) => a.startMs - b.startMs)
	const merged: Array<{ startMs: number; endMs: number }> = [{ ...sorted[0]! }]
	for (let i = 1; i < sorted.length; i++) {
		const current = sorted[i]!
		const last = merged[merged.length - 1]!
		if (current.startMs <= last.endMs) {
			last.endMs = Math.max(last.endMs, current.endMs)
			continue
		}
		merged.push({ ...current })
	}
	return merged
}

/**
 * Build opaque busy intervals for an ENP day view (times only).
 * Includes QLegal holds (+ optional lane filter) and Google Calendar busy periods.
 * With a sessionMode filter, notarization holds are ignored (REN/IEN may overlap);
 * consultation still shows. IEN also ignores Google busy.
 */
export function buildEnpBusyHoldIntervals(input: {
	fromMs: number
	toMs: number
	bookedHolds: readonly BookedHold[]
	googleBusy?: readonly BusyPeriod[]
	sessionMode?: NotarizationSessionMode
}): BusyHoldInterval[] {
	const holds = input.sessionMode
		? filterBookedHoldsForNotarizationLane(input.bookedHolds, input.sessionMode)
		: input.bookedHolds

	const raw: Array<{ startMs: number; endMs: number }> = []

	for (const hold of holds) {
		const startMs = Date.parse(hold.start)
		if (!Number.isFinite(startMs) || hold.holdMinutes <= 0) continue
		const endMs = startMs + hold.holdMinutes * 60_000
		const clipped = clipInterval(startMs, endMs, input.fromMs, input.toMs)
		if (clipped) raw.push(clipped)
	}

	const includeGoogleBusy = input.sessionMode !== "in_person"
	for (const busy of includeGoogleBusy ? (input.googleBusy ?? []) : []) {
		const startMs = Date.parse(busy.start)
		const endMs = Date.parse(busy.end)
		if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue
		const clipped = clipInterval(startMs, endMs, input.fromMs, input.toMs)
		if (clipped) raw.push(clipped)
	}

	return mergeIntervals(raw).map(interval => ({
		start: new Date(interval.startMs).toISOString(),
		end: new Date(interval.endMs).toISOString(),
	}))
}

export function defaultBusyHoldsTimeZone(timeZone?: string | null): string {
	const candidate = timeZone?.trim() || ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE
	try {
		new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(0)
		return candidate
	} catch {
		return ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE
	}
}

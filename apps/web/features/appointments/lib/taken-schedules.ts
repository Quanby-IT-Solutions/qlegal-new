import type { EnpBusyHoldInterval } from "@repo/contracts"

export const TAKEN_SCHEDULES_TIME_ZONE = "Asia/Manila" as const

/** Default notarization hold used for soft overlap warnings in Send Quote. */
export const TAKEN_SCHEDULE_OVERLAP_HOLD_MINUTES = 60 as const

/** Manila `YYYY-MM-DD` for an ISO instant (empty when invalid). */
export function manilaDateKeyFromIso(iso: string | null | undefined): string {
	if (!iso?.trim()) return ""
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return ""
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone: TAKEN_SCHEDULES_TIME_ZONE,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(d)
	const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? ""
	const year = get("year")
	const month = get("month")
	const day = get("day")
	if (!year || !month || !day) return ""
	return `${year}-${month}-${day}`
}

export function formatManilaClock(iso: string, timeZone: string = TAKEN_SCHEDULES_TIME_ZONE): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return new Intl.DateTimeFormat("en-PH", {
		timeZone,
		hour: "numeric",
		minute: "2-digit",
	}).format(d)
}

/** e.g. `1:00–2:00 AM` when both ends share the same meridiem; otherwise `1:00 AM–2:00 PM`. */
export function formatBusyHoldRange(
	hold: EnpBusyHoldInterval,
	timeZone: string = TAKEN_SCHEDULES_TIME_ZONE
): string {
	const start = formatManilaClock(hold.start, timeZone)
	const end = formatManilaClock(hold.end, timeZone)
	const startMeridiem = start.match(/\s(AM|PM)$/i)?.[1]
	const endMeridiem = end.match(/\s(AM|PM)$/i)?.[1]
	if (startMeridiem && endMeridiem && startMeridiem.toUpperCase() === endMeridiem.toUpperCase()) {
		const startClock = start.replace(/\s(AM|PM)$/i, "").trim()
		return `${startClock}–${end}`
	}
	return `${start}–${end}`
}

/** Half-open overlap between a candidate hold and any opaque busy interval. */
export function scheduledAtOverlapsBusyHolds(
	scheduledAt: string | null | undefined,
	holds: readonly EnpBusyHoldInterval[],
	holdMinutes: number = TAKEN_SCHEDULE_OVERLAP_HOLD_MINUTES
): boolean {
	if (!scheduledAt?.trim() || holds.length === 0) return false
	const startMs = Date.parse(scheduledAt)
	if (!Number.isFinite(startMs)) return false
	const endMs = startMs + Math.max(1, holdMinutes) * 60_000
	for (const hold of holds) {
		const holdStart = Date.parse(hold.start)
		const holdEnd = Date.parse(hold.end)
		if (!Number.isFinite(holdStart) || !Number.isFinite(holdEnd)) continue
		if (startMs < holdEnd && holdStart < endMs) return true
	}
	return false
}

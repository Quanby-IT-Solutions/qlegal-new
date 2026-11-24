/** Asia/Manila has no DST, so a fixed +08:00 offset is exact. */
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000

/** Manila wall clock now as `YYYY-MM-DDTHH:mm` (datetime-local contract). */
export function manilaNowDateTimeLocal(now: Date = new Date()): string {
	return new Date(now.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 16)
}

/** Today's Manila date as `YYYY-MM-DD` (for date input `max` / `min`). */
export function manilaTodayKey(now: Date = new Date()): string {
	return manilaNowDateTimeLocal(now).slice(0, 10)
}

/** True when a `YYYY-MM-DD` (or ISO starting with one) is after today in Manila. */
export function isFutureDateKey(value: string, now: Date = new Date()): boolean {
	const key = value.trim().slice(0, 10)
	if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false
	return key > manilaTodayKey(now)
}

/** True when a Manila `YYYY-MM-DD` + `HH:mm` is later than now. */
export function isFutureManilaDateTime(
	date: string,
	time: string,
	now: Date = new Date()
): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return false
	return `${date}T${time}` > manilaNowDateTimeLocal(now)
}

/** True when a Manila `YYYY-MM-DDTHH:mm` is earlier than the current minute. */
export function isPastDateTimeLocal(value: string, now: Date = new Date()): boolean {
	const v = value.trim().slice(0, 16)
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return false
	return v < manilaNowDateTimeLocal(now)
}

/** Manila wall-clock `YYYY-MM-DDTHH:mm[:ss]` → UTC ISO, independent of the browser zone. */
export function manilaDateTimeLocalToIso(value: string): string | null {
	const v = value.trim()
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(v)) return null
	const withSeconds = v.length === 16 ? `${v}:00` : v
	const parsed = new Date(`${withSeconds}+08:00`)
	return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

/** UTC ISO (or parseable instant) → Manila wall-clock `YYYY-MM-DDTHH:mm` for datetime-local. */
export function isoToManilaDateTimeLocal(iso: string): string | null {
	const trimmed = iso.trim()
	if (!trimmed) return null
	const parsed = new Date(trimmed)
	if (Number.isNaN(parsed.getTime())) return null
	return new Date(parsed.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 16)
}

export const FUTURE_DATE_ERROR = "This date can't be in the future."
export const PAST_APPOINTMENT_ERROR = "Choose an appointment time that hasn't passed yet."

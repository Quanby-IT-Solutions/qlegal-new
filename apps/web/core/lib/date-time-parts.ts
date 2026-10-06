import { format, isValid, parse } from "date-fns"

const DATE_KEY_FORMAT = "yyyy-MM-dd"
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^\d{2}:\d{2}$/

/** `YYYY-MM-DDTHH:mm` → `{ date, time }`; empty parts for blank/invalid input. */
export function splitDateTimeLocal(value: string | null | undefined): {
	date: string
	time: string
} {
	const [date = "", time = ""] = (value ?? "").trim().split("T")
	return {
		date: DATE_KEY_RE.test(date) ? date : "",
		time: TIME_RE.test(time.slice(0, 5)) ? time.slice(0, 5) : "",
	}
}

/** `{ date, time }` → `YYYY-MM-DDTHH:mm`, or "" until both parts are set. */
export function joinDateTimeLocal(date: string, time: string): string {
	if (!DATE_KEY_RE.test(date) || !TIME_RE.test(time)) return ""
	return `${date}T${time}`
}

/** `YYYY-MM-DD` → local-midnight Date (undefined when blank/invalid). */
export function dateKeyToDate(key: string | null | undefined): Date | undefined {
	if (!key || !DATE_KEY_RE.test(key)) return undefined
	const parsed = parse(key, DATE_KEY_FORMAT, new Date())
	return isValid(parsed) ? parsed : undefined
}

export type Meridiem = "AM" | "PM"

export interface Time12Parts {
	/** `1`–`12`, or "" when unset. */
	hour: string
	/** `00`–`59`, or "" when unset. */
	minute: string
	meridiem: Meridiem
}

/** `HH:mm` → 12-hour parts; `fallbackMeridiem` is used when the time is blank/invalid. */
export function splitTime12(time: string, fallbackMeridiem: Meridiem = "AM"): Time12Parts {
	if (!TIME_RE.test(time)) return { hour: "", minute: "", meridiem: fallbackMeridiem }
	const [h, m] = time.split(":").map(Number) as [number, number]
	if (h > 23 || m > 59) return { hour: "", minute: "", meridiem: fallbackMeridiem }
	return {
		hour: String(h % 12 === 0 ? 12 : h % 12),
		minute: String(m).padStart(2, "0"),
		meridiem: h >= 12 ? "PM" : "AM",
	}
}

/** 12-hour hour + meridiem → 0–23. */
export function to24Hour(hour: number, meridiem: Meridiem): number {
	return (hour % 12) + (meridiem === "PM" ? 12 : 0)
}

/** 12-hour parts → `HH:mm`, or "" until hour and minute are set. */
export function joinTime12({ hour, minute, meridiem }: Time12Parts): string {
	if (!hour || !minute) return ""
	const h = to24Hour(Number(hour), meridiem)
	return `${String(h).padStart(2, "0")}:${minute}`
}

/**
 * Masks free typing into a 12-hour `hh:mm`, dropping any digit that can't lead to a valid time
 * (hours 01–12, minutes 00–59). `3` becomes `03`, and `13` becomes `01:3`.
 */
export function formatTime12Text(raw: string): string {
	const [hRaw = "", mRaw] = raw.replace(/[^\d:]/g, "").split(":")
	const hourPart = mRaw !== undefined && hRaw.length === 1 ? `0${hRaw}` : hRaw
	const digits: string[] = []
	for (const d of hourPart + (mRaw ?? "")) {
		const n = digits.length
		if (n === 0) {
			if (d > "1") digits.push("0", d)
			else digits.push(d)
		} else if (n === 1) {
			if (digits[0] === "0") {
				if (d !== "0") digits.push(d)
			} else if (d <= "2") {
				digits.push(d)
			} else if (d <= "5") {
				digits.unshift("0")
				digits.push(d)
			}
		} else if (n === 2) {
			if (d <= "5") digits.push(d)
		} else if (n === 3) {
			digits.push(d)
		}
	}
	const text = digits.join("")
	if (digits.length > 2) return `${text.slice(0, 2)}:${text.slice(2)}`
	return digits.length === 2 && mRaw !== undefined ? `${text}:` : text
}

/** Completes a partial `h`, `hh:`, or `hh:m` entry to `hh:mm` on blur; "" if it can't be valid. */
export function normalizeTime12Text(text: string): string {
	if (!text) return ""
	const [h = "", m = ""] = text.split(":")
	const next = `${h.padStart(2, "0")}:${m.padEnd(2, "0")}`
	return parseTime12Text(next) ? next : ""
}

/** `hh:mm` (12-hour clock) → hour/minute parts, or null when incomplete/out of range. */
export function parseTime12Text(text: string): { hour: string; minute: string } | null {
	const match = /^(\d{1,2}):(\d{2})$/.exec(text)
	if (!match) return null
	const hour = Number(match[1])
	const minute = Number(match[2])
	if (hour < 1 || hour > 12 || minute > 59) return null
	return { hour: String(hour), minute: match[2]! }
}

/** Local Date → `YYYY-MM-DD`. */
export function dateToDateKey(date: Date): string {
	return format(date, DATE_KEY_FORMAT)
}

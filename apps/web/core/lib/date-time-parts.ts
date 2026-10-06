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

/** Local Date → `YYYY-MM-DD`. */
export function dateToDateKey(date: Date): string {
	return format(date, DATE_KEY_FORMAT)
}

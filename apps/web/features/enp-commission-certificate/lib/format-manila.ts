/**
 * Commission-certificate times, always in Philippine time (Asia/Manila), whatever the browser's
 * own zone is (T-007, Ken answer 4). An unreadable value shows as "—", never "Invalid Date".
 */
const MANILA = "Asia/Manila"

function parse(value: string | null | undefined): Date | null {
	if (!value) return null
	const date = new Date(value)
	return Number.isNaN(date.getTime()) ? null : date
}

function parts(date: Date, options: Intl.DateTimeFormatOptions) {
	const out: Record<string, string> = {}
	for (const part of new Intl.DateTimeFormat("en-US", {
		timeZone: MANILA,
		...options,
	}).formatToParts(date)) {
		out[part.type] = part.value
	}
	return out
}

/** Admin table cells: `17/11/2026, 9:41 AM` (the column header says PHT). */
export function formatManilaAdminDateTime(value: string | null | undefined): string {
	const date = parse(value)
	if (!date) return "—"
	const p = parts(date, {
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
		hour12: true,
	})
	return `${p.day}/${p.month}/${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod}`
}

/** Admin short date: `17/11/2026`. */
export function formatManilaAdminDate(value: string | null | undefined): string {
	const date = parse(value)
	if (!date) return "—"
	const p = parts(date, { day: "2-digit", month: "2-digit", year: "numeric" })
	return `${p.day}/${p.month}/${p.year}`
}

/** What the ENP and the NPN panel read: `17 Nov 2026, 9:52 AM (PHT)`. */
export function formatManilaDateTimePht(value: string | null | undefined): string {
	const date = parse(value)
	if (!date) return "—"
	const p = parts(date, {
		day: "numeric",
		month: "short",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
		hour12: true,
	})
	return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod} (PHT)`
}

/** Day only, for card copy: `17 Nov 2026`. */
export function formatManilaDay(value: string | null | undefined): string {
	const date = parse(value)
	if (!date) return "—"
	const p = parts(date, { day: "numeric", month: "short", year: "numeric" })
	return `${p.day} ${p.month} ${p.year}`
}

import { addIsoDays, manilaToday } from "@/modules/v1/notarization-logs/notarization-log-range"

export type EnpPerformancePeriod = "daily" | "weekly" | "monthly" | "yearly"

export type EnpPerformanceRange = {
	period: EnpPerformancePeriod
	from: string
	to: string
	priorFrom: string
	priorTo: string
}

/** UTC weekday for a Manila calendar `YYYY-MM-DD` (0 = Sunday). */
function weekdayUtc(iso: string): number {
	const [year, month, day] = iso.split("-").map(Number)
	return new Date(Date.UTC(year!, month! - 1, day!)).getUTCDay()
}

/** Monday–Sunday week containing `day` (Manila calendar dates). */
export function manilaWeekContaining(day: string): { from: string; to: string } {
	const dow = weekdayUtc(day)
	const mondayOffset = dow === 0 ? -6 : 1 - dow
	const from = addIsoDays(day, mondayOffset)
	return { from, to: addIsoDays(from, 6) }
}

/** 1st of the Manila month through `today`. */
export function manilaMonthToDate(today: string): { from: string; to: string } {
	return { from: `${today.slice(0, 7)}-01`, to: today }
}

/** Same day last month, capped to that month's last day (e.g. Mar 31 → Feb 28). */
export function priorMonthSameDay(today: string): string {
	const [year, month, day] = today.split("-").map(Number)
	let priorYear = year!
	let priorMonth = month! - 1
	if (priorMonth === 0) {
		priorMonth = 12
		priorYear -= 1
	}
	const lastDay = new Date(Date.UTC(priorYear, priorMonth, 0)).getUTCDate()
	const cappedDay = Math.min(day!, lastDay)
	return `${priorYear}-${String(priorMonth).padStart(2, "0")}-${String(cappedDay).padStart(2, "0")}`
}

/** Cap prior-year end to Dec 31 when current day is after that year ends (e.g. leap day). */
function priorYearSameDay(today: string): string {
	const [year, month, day] = today.split("-").map(Number)
	const priorYear = year! - 1
	const candidate = `${priorYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
	const utc = new Date(Date.UTC(priorYear, month! - 1, day!))
	if (
		utc.getUTCFullYear() !== priorYear ||
		utc.getUTCMonth() !== month! - 1 ||
		utc.getUTCDate() !== day!
	) {
		return `${priorYear}-12-31`
	}
	return candidate
}

export function rangeForEnpPerformancePeriod(
	period: EnpPerformancePeriod,
	now = new Date()
): EnpPerformanceRange {
	const today = manilaToday(now)

	if (period === "daily") {
		const prior = addIsoDays(today, -1)
		return { period, from: today, to: today, priorFrom: prior, priorTo: prior }
	}

	if (period === "weekly") {
		const { from, to } = manilaWeekContaining(today)
		return {
			period,
			from,
			to,
			priorFrom: addIsoDays(from, -7),
			priorTo: addIsoDays(to, -7),
		}
	}

	if (period === "monthly") {
		const { from, to } = manilaMonthToDate(today)
		const priorTo = priorMonthSameDay(today)
		return {
			period,
			from,
			to,
			priorFrom: `${priorTo.slice(0, 7)}-01`,
			priorTo,
		}
	}

	const yearStart = `${today.slice(0, 4)}-01-01`
	const priorTo = priorYearSameDay(today)
	const priorFrom = `${priorTo.slice(0, 4)}-01-01`
	return { period, from: yearStart, to: today, priorFrom, priorTo }
}

export function changePct(current: number, prior: number): number | null {
	if (prior <= 0) return current > 0 ? null : 0
	return Math.round(((current - prior) / prior) * 1000) / 10
}

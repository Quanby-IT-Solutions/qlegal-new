import { addIsoDays, formatRangeLabel, manilaToday } from "@/features/admin/lib/notarization-log-range"

export type EnpPerformancePeriod = "daily" | "weekly" | "monthly" | "yearly"

export const ENP_PERFORMANCE_PERIODS: { value: EnpPerformancePeriod; label: string }[] = [
	{ value: "daily", label: "Daily" },
	{ value: "weekly", label: "Weekly" },
	{ value: "monthly", label: "Monthly" },
	{ value: "yearly", label: "Yearly" },
]

/** UTC weekday for a Manila calendar `YYYY-MM-DD` (0 = Sunday). */
function weekdayUtc(iso: string): number {
	const [year, month, day] = iso.split("-").map(Number)
	return new Date(Date.UTC(year!, month! - 1, day!)).getUTCDay()
}

function manilaWeekContaining(day: string): { from: string; to: string } {
	const dow = weekdayUtc(day)
	const mondayOffset = dow === 0 ? -6 : 1 - dow
	const from = addIsoDays(day, mondayOffset)
	return { from, to: addIsoDays(from, 6) }
}

function priorYearSameDay(today: string): string {
	const [year, month, day] = today.split("-").map(Number)
	const priorYear = year! - 1
	const utc = new Date(Date.UTC(priorYear, month! - 1, day!))
	if (
		utc.getUTCFullYear() !== priorYear ||
		utc.getUTCMonth() !== month! - 1 ||
		utc.getUTCDate() !== day!
	) {
		return `${priorYear}-12-31`
	}
	return `${priorYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

/** Client-side range preview (server is source of truth for the query). */
export function previewEnpPerformanceRange(
	period: EnpPerformancePeriod,
	now = new Date()
): { from: string; to: string; label: string } {
	const today = manilaToday(now)
	if (period === "daily") {
		return { from: today, to: today, label: formatRangeLabel(today, today) }
	}
	if (period === "weekly") {
		const { from, to } = manilaWeekContaining(today)
		return { from, to, label: formatRangeLabel(from, to) }
	}
	if (period === "monthly") {
		const from = `${today.slice(0, 7)}-01`
		return { from, to: today, label: formatRangeLabel(from, today) }
	}
	const from = `${today.slice(0, 4)}-01-01`
	return { from, to: today, label: formatRangeLabel(from, today) }
}

export { formatRangeLabel }

import { manilaMonthBounds, manilaYearMonth } from "@repo/contracts"

import { manilaDateStart } from "@/modules/v1/client-billing/lib/billing-period"

export type QreditUsagePeriodPreset = "today" | "yesterday" | "month" | "all" | "custom"

const MANILA_OFFSET_MS = 8 * 60 * 60_000
const ALL_TIME_FROM = "2020-01-01T00:00:00.000Z"

function manilaCalendarDate(at: Date): string {
	const manila = new Date(at.getTime() + MANILA_OFFSET_MS)
	const year = manila.getUTCFullYear()
	const month = String(manila.getUTCMonth() + 1).padStart(2, "0")
	const day = String(manila.getUTCDate()).padStart(2, "0")
	return `${year}-${month}-${day}`
}

/** Resolve accounting period presets to an exclusive `[from, to)` window (UTC ISO). */
export function resolveQreditUsagePeriod(input: {
	period: QreditUsagePeriodPreset
	from?: string
	to?: string
	now?: Date
}): { from: string; to: string } {
	const now = input.now ?? new Date()

	if (input.period === "custom") {
		if (!input.from || !input.to) {
			throw new Error("`from` and `to` are required when period is custom")
		}
		if (new Date(input.from) >= new Date(input.to)) {
			throw new Error("`from` must be before `to`")
		}
		return { from: input.from, to: input.to }
	}

	if (input.period === "all") {
		return { from: ALL_TIME_FROM, to: new Date(now.getTime() + 86_400_000).toISOString() }
	}

	if (input.period === "month") {
		const { year, month } = manilaYearMonth(now)
		const { start, end } = manilaMonthBounds(year, month)
		return { from: start.toISOString(), to: end.toISOString() }
	}

	const todayStr = manilaCalendarDate(now)
	const todayStart = manilaDateStart(todayStr)
	if (!todayStart) {
		throw new Error(`Invalid Manila calendar date: ${todayStr}`)
	}

	if (input.period === "today") {
		return {
			from: todayStart.toISOString(),
			to: new Date(todayStart.getTime() + 86_400_000).toISOString(),
		}
	}

	// yesterday
	const yesterdayStart = new Date(todayStart.getTime() - 86_400_000)
	return { from: yesterdayStart.toISOString(), to: todayStart.toISOString() }
}

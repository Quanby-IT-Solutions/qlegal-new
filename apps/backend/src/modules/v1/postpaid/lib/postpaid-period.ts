/** Asia/Manila is UTC+8 all year (no DST). */
const MANILA_OFFSET_MS = 8 * 60 * 60_000

export type PostpaidPeriod = { periodStart: Date; periodEnd: Date }

/** Calendar month (Asia/Manila) containing `at`, as UTC instants: [start, end). */
export function postpaidPeriodContaining(at: Date): PostpaidPeriod {
	const manila = new Date(at.getTime() + MANILA_OFFSET_MS)
	const year = manila.getUTCFullYear()
	const month = manila.getUTCMonth()
	return {
		periodStart: new Date(Date.UTC(year, month, 1) - MANILA_OFFSET_MS),
		periodEnd: new Date(Date.UTC(year, month + 1, 1) - MANILA_OFFSET_MS),
	}
}

/** The month before the one containing `at` — what the statement run on the 1st bills. */
export function previousPostpaidPeriod(at: Date): PostpaidPeriod {
	const { periodStart } = postpaidPeriodContaining(at)
	return postpaidPeriodContaining(new Date(periodStart.getTime() - 1))
}

/**
 * Due date for a statement: Manila midnight on `dueDayOfMonth` of the issue month.
 * If issued after that day, rolls to the same day next Manila month so it isn't already overdue.
 * Day is clamped to 1–28 to avoid month-length edge cases.
 */
export function postpaidDueAt(issuedAt: Date, dueDayOfMonth: number): Date {
	const day = Math.min(28, Math.max(1, Math.floor(dueDayOfMonth)))
	const manila = new Date(issuedAt.getTime() + MANILA_OFFSET_MS)
	let year = manila.getUTCFullYear()
	let month = manila.getUTCMonth()
	if (manila.getUTCDate() > day) {
		month += 1
		if (month > 11) {
			month = 0
			year += 1
		}
	}
	return new Date(Date.UTC(year, month, day) - MANILA_OFFSET_MS)
}

/** e.g. "October 2026" for the month that starts at `periodStart`. */
export function postpaidPeriodLabel(periodStart: Date): string {
	const manila = new Date(periodStart.getTime() + MANILA_OFFSET_MS)
	return manila.toLocaleString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" })
}

/** e.g. "2026-10" for invoice filenames (Asia/Manila calendar month of `periodStart`). */
export function postpaidPeriodMonthKey(periodStart: Date): string {
	const manila = new Date(periodStart.getTime() + MANILA_OFFSET_MS)
	const year = manila.getUTCFullYear()
	const month = String(manila.getUTCMonth() + 1).padStart(2, "0")
	return `${year}-${month}`
}

/** Resolve a Manila `YYYY-MM` key to the same [start, end) used by statement periods. */
export function periodFromMonthKey(periodKey: string): PostpaidPeriod | null {
	const match = /^(\d{4})-(\d{2})$/.exec(periodKey.trim())
	if (!match) return null
	const year = Number(match[1])
	const month = Number(match[2])
	if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null
	return postpaidPeriodContaining(new Date(Date.UTC(year, month - 1, 1) - MANILA_OFFSET_MS))
}

/** Asia/Manila is UTC+8 all year (no DST). */
const MANILA_OFFSET_MS = 8 * 60 * 60_000
const DAY_MS = 24 * 60 * 60_000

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

export function postpaidDueAt(issuedAt: Date, graceDays: number): Date {
	return new Date(issuedAt.getTime() + Math.max(0, Math.floor(graceDays)) * DAY_MS)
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

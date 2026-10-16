/** Asia/Manila is UTC+8 all year (no DST). */
const MANILA_OFFSET_MS = 8 * 60 * 60_000
const DAY_MS = 24 * 60 * 60_000

export type BillingPeriod = { periodStart: Date; periodEnd: Date }

/** Calendar month (Asia/Manila) containing `at`, as UTC instants: [start, end). */
export function billingPeriodContaining(at: Date): BillingPeriod {
	const manila = new Date(at.getTime() + MANILA_OFFSET_MS)
	const year = manila.getUTCFullYear()
	const month = manila.getUTCMonth()
	return {
		periodStart: new Date(Date.UTC(year, month, 1) - MANILA_OFFSET_MS),
		periodEnd: new Date(Date.UTC(year, month + 1, 1) - MANILA_OFFSET_MS),
	}
}

/** The month before the one containing `at`, which is what the run on the 1st bills. */
export function previousBillingPeriod(at: Date): BillingPeriod {
	const { periodStart } = billingPeriodContaining(at)
	return billingPeriodContaining(new Date(periodStart.getTime() - 1))
}

export function statementDueAt(issuedAt: Date, termsDays: number): Date {
	return new Date(issuedAt.getTime() + Math.max(0, Math.floor(termsDays)) * DAY_MS)
}

/** e.g. "October 2026" for the month that starts at `periodStart`. */
export function billingPeriodLabel(periodStart: Date): string {
	const manila = new Date(periodStart.getTime() + MANILA_OFFSET_MS)
	return manila.toLocaleString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" })
}

/** True when `dueAt` falls within the next `days` days (and has not passed yet). */
export function isDueWithin(dueAt: Date, now: Date, days: number): boolean {
	const diff = dueAt.getTime() - now.getTime()
	return diff > 0 && diff <= days * DAY_MS
}

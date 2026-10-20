/** Asia/Manila is UTC+8 all year (no DST). */
const MANILA_OFFSET_MS = 8 * 60 * 60_000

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

/** The month before the one containing `at`, which is what the run on the 1st issues. */
export function previousBillingPeriod(at: Date): BillingPeriod {
	const { periodStart } = billingPeriodContaining(at)
	return billingPeriodContaining(new Date(periodStart.getTime() - 1))
}

/** Start of a YYYY-MM-DD calendar day in Asia/Manila, as a UTC instant. */
export function manilaDateStart(isoDate: string): Date | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
	if (!match) return null
	const year = Number(match[1])
	const month = Number(match[2])
	const day = Number(match[3])
	if (month < 1 || month > 12 || day < 1 || day > 31) return null
	const start = new Date(Date.UTC(year, month - 1, day) - MANILA_OFFSET_MS)
	const manila = new Date(start.getTime() + MANILA_OFFSET_MS)
	if (
		manila.getUTCFullYear() !== year ||
		manila.getUTCMonth() !== month - 1 ||
		manila.getUTCDate() !== day
	) {
		return null
	}
	return start
}

/** e.g. "October 2026" for the month that starts at `periodStart`. */
export function billingPeriodLabel(periodStart: Date): string {
	const manila = new Date(periodStart.getTime() + MANILA_OFFSET_MS)
	return manila.toLocaleString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" })
}

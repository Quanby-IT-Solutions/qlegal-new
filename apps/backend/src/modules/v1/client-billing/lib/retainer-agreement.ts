import type { BillingPeriod } from "./billing-period"

export type RetainerWindow = {
	id: string
	monthlyAmountPhp: number
	coverage: string
	startsAt: Date
	endsAt: Date | null
}

/** A month the agreement touches gets one full line. Later months after `endsAt` do not. */
export function retainerCoversPeriod(
	agreement: { startsAt: Date; endsAt: Date | null },
	period: BillingPeriod
): boolean {
	return (
		agreement.startsAt < period.periodEnd &&
		(agreement.endsAt === null || agreement.endsAt > period.periodStart)
	)
}

/** When more than one agreement touches the month, the one that started latest is billed. */
export function chooseRetainerForPeriod<T extends RetainerWindow>(
	agreements: T[],
	period: BillingPeriod
): T | null {
	let chosen: T | null = null
	for (const agreement of agreements) {
		if (!retainerCoversPeriod(agreement, period)) continue
		if (!chosen || agreement.startsAt > chosen.startsAt) chosen = agreement
	}
	return chosen
}

/**
 * The charge to add for this period, or null when nothing covers it or the line is already there.
 * A second call for the same period (hourly catch-up) returns null.
 */
export function retainerChargeToInsert(args: {
	agreements: RetainerWindow[]
	period: BillingPeriod
	chargedPeriodStarts: Date[]
}): { retainerId: string; amountPhp: number; description: string; periodStart: Date } | null {
	const chosen = chooseRetainerForPeriod(args.agreements, args.period)
	if (!chosen) return null
	const alreadyCharged = args.chargedPeriodStarts.some(
		start => start.getTime() === args.period.periodStart.getTime()
	)
	if (alreadyCharged) return null
	return {
		retainerId: chosen.id,
		amountPhp: chosen.monthlyAmountPhp,
		description: retainerChargeDescription(chosen.coverage),
		periodStart: args.period.periodStart,
	}
}

export function retainerChargeDescription(coverage: string): string {
	const text = coverage.trim()
	return text.length > 0 ? `Monthly retainer: ${text}` : "Monthly retainer"
}

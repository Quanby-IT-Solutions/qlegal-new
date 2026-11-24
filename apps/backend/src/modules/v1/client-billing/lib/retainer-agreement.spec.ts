import { billingPeriodContaining } from "./billing-period"
import {
	chooseRetainerForPeriod,
	retainerChargeDescription,
	retainerChargeToInsert,
	retainerCoversPeriod,
	type RetainerWindow,
} from "./retainer-agreement"

const OCTOBER = billingPeriodContaining(new Date("2026-10-15T00:00:00.000Z"))
const NOVEMBER = billingPeriodContaining(new Date("2026-11-15T00:00:00.000Z"))

function agreement(
	partial: Partial<RetainerWindow> & Pick<RetainerWindow, "id" | "startsAt">
): RetainerWindow {
	return {
		monthlyAmountPhp: 20000,
		coverage: "Routine company notarization",
		endsAt: null,
		...partial,
	}
}

describe("retainer agreement overlap", () => {
	it("covers a month the agreement touches, including a partial first or last month", () => {
		const midMonth = agreement({
			id: "a",
			startsAt: new Date("2026-10-18T16:00:00.000Z"),
			endsAt: new Date("2026-10-20T16:00:00.000Z"),
		})
		expect(retainerCoversPeriod(midMonth, OCTOBER)).toBe(true)
		expect(retainerCoversPeriod(midMonth, NOVEMBER)).toBe(false)
	})

	it("skips months after the agreement ends", () => {
		const ended = agreement({
			id: "a",
			startsAt: new Date("2026-08-31T16:00:00.000Z"),
			endsAt: new Date("2026-09-30T16:00:00.000Z"),
		})
		expect(retainerCoversPeriod(ended, OCTOBER)).toBe(false)
	})

	it("bills one agreement per month, the one that started latest", () => {
		const earlier = agreement({
			id: "earlier",
			startsAt: new Date("2026-09-01T16:00:00.000Z"),
			endsAt: new Date("2026-10-15T16:00:00.000Z"),
			monthlyAmountPhp: 10000,
		})
		const later = agreement({
			id: "later",
			startsAt: new Date("2026-10-15T16:00:00.000Z"),
			monthlyAmountPhp: 25000,
		})
		expect(chooseRetainerForPeriod([earlier, later], OCTOBER)?.id).toBe("later")
		expect(chooseRetainerForPeriod([earlier, later], NOVEMBER)?.id).toBe("later")
	})

	it("adds one line for the month and none on a later catch-up", () => {
		const agreements = [agreement({ id: "a", startsAt: new Date("2026-09-01T16:00:00.000Z") })]
		const first = retainerChargeToInsert({
			agreements,
			period: OCTOBER,
			chargedPeriodStarts: [],
		})
		expect(first).toEqual({
			retainerId: "a",
			amountPhp: 20000,
			description: "Monthly retainer: Routine company notarization",
			periodStart: OCTOBER.periodStart,
		})
		const again = retainerChargeToInsert({
			agreements,
			period: OCTOBER,
			chargedPeriodStarts: [OCTOBER.periodStart],
		})
		expect(again).toBeNull()
		expect(retainerChargeDescription("Routine company notarization")).toBe(
			"Monthly retainer: Routine company notarization"
		)
	})
})

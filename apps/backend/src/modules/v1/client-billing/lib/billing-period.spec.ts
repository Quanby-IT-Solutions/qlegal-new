import {
	billingPeriodContaining,
	billingPeriodLabel,
	previousBillingPeriod,
} from "./billing-period"

describe("billing period", () => {
	it("uses Asia/Manila month boundaries", () => {
		const period = billingPeriodContaining(new Date("2026-10-19T00:00:00.000Z"))
		expect(period.periodStart.toISOString()).toBe("2026-09-30T16:00:00.000Z")
		expect(period.periodEnd.toISOString()).toBe("2026-10-31T16:00:00.000Z")
		expect(billingPeriodLabel(period.periodStart)).toBe("October 2026")
	})

	it("issues the previous Manila month", () => {
		const period = previousBillingPeriod(new Date("2026-11-01T00:00:00.000Z"))
		expect(billingPeriodLabel(period.periodStart)).toBe("October 2026")
	})
})

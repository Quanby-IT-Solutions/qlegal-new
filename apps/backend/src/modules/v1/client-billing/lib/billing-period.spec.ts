import {
	billingPeriodContaining,
	billingPeriodLabel,
	isDueWithin,
	previousBillingPeriod,
	statementDueAt,
} from "./billing-period"

describe("billingPeriodContaining", () => {
	it("returns the Manila calendar month as UTC instants", () => {
		const { periodStart, periodEnd } = billingPeriodContaining(new Date("2026-10-15T04:00:00Z"))
		expect(periodStart.toISOString()).toBe("2026-09-30T16:00:00.000Z")
		expect(periodEnd.toISOString()).toBe("2026-10-31T16:00:00.000Z")
	})

	it("puts late-evening UTC on the last day into the next Manila month", () => {
		const { periodStart } = billingPeriodContaining(new Date("2026-10-31T17:00:00Z"))
		expect(periodStart.toISOString()).toBe("2026-10-31T16:00:00.000Z")
	})

	it("rolls over the year", () => {
		const { periodStart, periodEnd } = billingPeriodContaining(new Date("2026-12-20T00:00:00Z"))
		expect(periodStart.toISOString()).toBe("2026-11-30T16:00:00.000Z")
		expect(periodEnd.toISOString()).toBe("2026-12-31T16:00:00.000Z")
	})
})

describe("previousBillingPeriod", () => {
	it("returns the month before, as billed by the run on the 1st", () => {
		const { periodStart, periodEnd } = previousBillingPeriod(new Date("2026-11-01T01:00:00Z"))
		expect(periodStart.toISOString()).toBe("2026-09-30T16:00:00.000Z")
		expect(periodEnd.toISOString()).toBe("2026-10-31T16:00:00.000Z")
	})

	it("handles January", () => {
		const { periodStart } = previousBillingPeriod(new Date("2027-01-01T00:00:00Z"))
		expect(periodStart.toISOString()).toBe("2026-11-30T16:00:00.000Z")
	})
})

describe("statementDueAt", () => {
	it("adds the terms in days", () => {
		expect(statementDueAt(new Date("2026-11-01T00:00:00Z"), 30).toISOString()).toBe(
			"2026-12-01T00:00:00.000Z"
		)
	})
})

describe("billingPeriodLabel", () => {
	it("labels the Manila month", () => {
		expect(billingPeriodLabel(new Date("2026-09-30T16:00:00Z"))).toBe("October 2026")
	})
})

describe("isDueWithin", () => {
	const now = new Date("2026-11-01T00:00:00Z")

	it("is true inside the window", () => {
		expect(isDueWithin(new Date("2026-11-03T00:00:00Z"), now, 3)).toBe(true)
	})

	it("is false outside the window or once past due", () => {
		expect(isDueWithin(new Date("2026-11-10T00:00:00Z"), now, 3)).toBe(false)
		expect(isDueWithin(new Date("2026-10-31T00:00:00Z"), now, 3)).toBe(false)
	})
})

import { computeSettlementDueAt } from "./settlement-due-at"

describe("computeSettlementDueAt", () => {
	it("adds 3 Philippine business days skipping weekends", () => {
		const paidAt = new Date("2026-07-03T10:00:00+08:00")
		const due = computeSettlementDueAt(paidAt, 3)
		expect(due.getDay()).not.toBe(0)
		expect(due.getDay()).not.toBe(6)
		expect(due.getTime()).toBeGreaterThan(paidAt.getTime())
	})

	it("skips Saturday and Sunday when counting business days", () => {
		const paidAt = new Date("2026-07-02T12:00:00+08:00")
		const due = computeSettlementDueAt(paidAt, 3)
		expect(due.toISOString().slice(0, 10)).toBe("2026-07-07")
	})
})

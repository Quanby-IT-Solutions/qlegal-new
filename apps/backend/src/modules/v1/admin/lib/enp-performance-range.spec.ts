import {
	changePct,
	manilaWeekContaining,
	rangeForEnpPerformancePeriod,
} from "./enp-performance-range"

describe("enp-performance-range", () => {
	it("daily uses today and yesterday", () => {
		const now = new Date("2026-03-15T08:00:00+08:00")
		expect(rangeForEnpPerformancePeriod("daily", now)).toEqual({
			period: "daily",
			from: "2026-03-15",
			to: "2026-03-15",
			priorFrom: "2026-03-14",
			priorTo: "2026-03-14",
		})
	})

	it("weekly is Mon–Sun containing today", () => {
		// Sunday 2026-03-15 Manila → week Mon 3/9 – Sun 3/15
		const now = new Date("2026-03-15T12:00:00+08:00")
		expect(manilaWeekContaining("2026-03-15")).toEqual({
			from: "2026-03-09",
			to: "2026-03-15",
		})
		expect(rangeForEnpPerformancePeriod("weekly", now)).toEqual({
			period: "weekly",
			from: "2026-03-09",
			to: "2026-03-15",
			priorFrom: "2026-03-02",
			priorTo: "2026-03-08",
		})
	})

	it("monthly is month-to-date with prior month same day", () => {
		const now = new Date("2026-03-15T12:00:00+08:00")
		expect(rangeForEnpPerformancePeriod("monthly", now)).toEqual({
			period: "monthly",
			from: "2026-03-01",
			to: "2026-03-15",
			priorFrom: "2026-02-01",
			priorTo: "2026-02-15",
		})
	})

	it("monthly prior period caps to last day of prior month", () => {
		const now = new Date("2026-03-31T12:00:00+08:00")
		expect(rangeForEnpPerformancePeriod("monthly", now)).toEqual({
			period: "monthly",
			from: "2026-03-01",
			to: "2026-03-31",
			priorFrom: "2026-02-01",
			priorTo: "2026-02-28",
		})
	})

	it("yearly is Jan 1 through today with prior year capped", () => {
		const now = new Date("2026-03-15T12:00:00+08:00")
		expect(rangeForEnpPerformancePeriod("yearly", now)).toEqual({
			period: "yearly",
			from: "2026-01-01",
			to: "2026-03-15",
			priorFrom: "2025-01-01",
			priorTo: "2025-03-15",
		})
	})

	it("changePct handles zero prior", () => {
		expect(changePct(5, 0)).toBeNull()
		expect(changePct(0, 0)).toBe(0)
		expect(changePct(12, 10)).toBe(20)
	})
})

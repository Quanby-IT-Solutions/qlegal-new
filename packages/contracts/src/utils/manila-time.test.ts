import { describe, expect, it } from "vitest"

import {
	isFutureManilaCalendarYmd,
	manilaBookYearKey,
	manilaMonthBounds,
	manilaTodayKey,
	manilaYearMonth,
} from "./manila-time.js"

describe("manilaYearMonth", () => {
	it("rolls into the next month once it is past midnight in Manila", () => {
		expect(manilaYearMonth("2026-09-30T16:00:00.000Z")).toEqual({ year: 2026, month: 10 })
		expect(manilaYearMonth("2026-09-30T15:59:59.999Z")).toEqual({ year: 2026, month: 9 })
	})

	it("rolls the year on New Year in Manila", () => {
		expect(manilaYearMonth("2026-12-31T16:30:00.000Z")).toEqual({ year: 2027, month: 1 })
	})
})

describe("manilaBookYearKey", () => {
	it("formats the Philippine-time month as YYYY-MM", () => {
		expect(manilaBookYearKey(new Date("2026-02-28T20:00:00.000Z"))).toBe("2026-03")
	})
})

describe("manilaMonthBounds", () => {
	it("returns midnight Manila on the 1st as UTC instants", () => {
		const { start, end } = manilaMonthBounds(2026, 10)
		expect(start.toISOString()).toBe("2026-09-30T16:00:00.000Z")
		expect(end.toISOString()).toBe("2026-10-31T16:00:00.000Z")
	})

	it("handles December into the next year", () => {
		expect(manilaMonthBounds(2026, 12).end.toISOString()).toBe("2026-12-31T16:00:00.000Z")
	})
})

describe("manilaTodayKey / isFutureManilaCalendarYmd", () => {
	it("uses the Manila calendar date, including just after midnight", () => {
		expect(manilaTodayKey(new Date("2026-11-14T15:59:59.999Z"))).toBe("2026-11-14")
		expect(manilaTodayKey(new Date("2026-11-14T16:00:00.000Z"))).toBe("2026-11-15")
	})

	it("treats today as not in the future and the next day as future", () => {
		const now = new Date("2026-11-14T15:59:59.999Z")
		expect(isFutureManilaCalendarYmd("2026-11-14", now)).toBe(false)
		expect(isFutureManilaCalendarYmd("2026-11-13", now)).toBe(false)
		expect(isFutureManilaCalendarYmd("2026-11-15", now)).toBe(true)
		expect(isFutureManilaCalendarYmd("2099-01-01", now)).toBe(true)
		expect(isFutureManilaCalendarYmd("not-a-date", now)).toBe(false)
	})
})

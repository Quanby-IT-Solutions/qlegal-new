import { addCalendarDays, calendarDaysBetween, manilaCalendarDate } from "./manila-calendar-date"

describe("manilaCalendarDate", () => {
	it("returns YYYY-MM-DD for a fixed UTC instant in Asia/Manila", () => {
		// 2026-03-14T16:00:00Z is already 2026-03-15 00:00 in Manila (UTC+8)
		expect(manilaCalendarDate(new Date("2026-03-14T16:00:00.000Z"))).toBe("2026-03-15")
	})

	it("stays on the previous Manila day just before midnight", () => {
		expect(manilaCalendarDate(new Date("2026-03-14T15:59:59.000Z"))).toBe("2026-03-14")
	})

	it("adds and diffs calendar days without a timezone shift", () => {
		expect(addCalendarDays("2026-11-10", 3)).toBe("2026-11-13")
		expect(calendarDaysBetween("2026-11-10", "2026-11-13")).toBe(3)
		expect(calendarDaysBetween("2026-11-11", "2026-11-10")).toBe(-1)
	})
})

import {
	formatCalendarDate,
	formatManilaDate,
	formatManilaSignedStamp,
	formatManilaSwornDate,
	formatOrdinalDay,
} from "./format-dates.js"

describe("formatOrdinalDay", () => {
	it("uses st, nd, rd, and th, including the teen exceptions", () => {
		expect(formatOrdinalDay(1)).toBe("1st")
		expect(formatOrdinalDay(2)).toBe("2nd")
		expect(formatOrdinalDay(3)).toBe("3rd")
		expect(formatOrdinalDay(4)).toBe("4th")
		expect(formatOrdinalDay(11)).toBe("11th")
		expect(formatOrdinalDay(12)).toBe("12th")
		expect(formatOrdinalDay(13)).toBe("13th")
		expect(formatOrdinalDay(21)).toBe("21st")
		expect(formatOrdinalDay(22)).toBe("22nd")
		expect(formatOrdinalDay(23)).toBe("23rd")
		expect(formatOrdinalDay(31)).toBe("31st")
	})
})

describe("Asia/Manila dates", () => {
	it("crosses the UTC day boundary at 2026-10-27T16:30:00Z", () => {
		const instant = new Date("2026-10-27T16:30:00.000Z")
		expect(formatManilaSwornDate(instant)).toBe("28th day of October, 2026")
		expect(formatManilaDate(instant)).toBe("28 October 2026")
		expect(formatManilaSignedStamp(instant)).toBe("28 October 2026 / 00:30:00 (UTC+8:00)")
	})

	it("keeps an instant that is still the same Manila day", () => {
		const instant = new Date("2026-10-27T15:30:00.000Z")
		expect(formatManilaSwornDate(instant)).toBe("27th day of October, 2026")
		expect(formatManilaSignedStamp(instant)).toBe("27 October 2026 / 23:30:00 (UTC+8:00)")
	})

	it("formats a stored calendar date without shifting it", () => {
		expect(formatCalendarDate("2026-10-22")).toBe("22 October 2026")
		expect(formatCalendarDate("2027-01-09")).toBe("9 January 2027")
		expect(formatCalendarDate("2028-12-30", "short")).toBe("Dec 30, 2028")
	})
})

import { describe, expect, it } from "vitest"

import { formatDeedDate, ordinalDay, parseDeedDate } from "@/features/legal-templates/lib/deed-date"

describe("ordinalDay", () => {
	it.each([
		[1, "1st"],
		[2, "2nd"],
		[3, "3rd"],
		[4, "4th"],
		[11, "11th"],
		[12, "12th"],
		[13, "13th"],
		[21, "21st"],
		[22, "22nd"],
		[23, "23rd"],
		[31, "31st"],
	])("%i → %s", (day, expected) => {
		expect(ordinalDay(day)).toBe(expected)
	})
})

describe("formatDeedDate", () => {
	it("writes the date the way deeds do", () => {
		expect(formatDeedDate(new Date(2026, 7, 18))).toBe("18th day of August, 2026")
		expect(formatDeedDate(new Date(2026, 0, 1))).toBe("1st day of January, 2026")
	})
})

describe("parseDeedDate", () => {
	it("reads a formatted date back", () => {
		expect(parseDeedDate("18th day of August, 2026")).toEqual(new Date(2026, 7, 18))
		expect(parseDeedDate("2 day of march 2026")).toEqual(new Date(2026, 2, 2))
	})

	it("returns undefined for anything else", () => {
		expect(parseDeedDate("")).toBeUndefined()
		expect(parseDeedDate("next Friday")).toBeUndefined()
		expect(parseDeedDate("31st day of February, 2026")).toBeUndefined()
	})
})

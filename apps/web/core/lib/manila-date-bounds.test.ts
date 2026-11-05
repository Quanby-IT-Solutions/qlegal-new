import { describe, expect, it } from "vitest"

import {
	isFutureDateKey,
	isFutureManilaDateTime,
	isPastDateTimeLocal,
	manilaNowDateTimeLocal,
	manilaTodayKey,
} from "./manila-date-bounds"

// 2026-11-04T23:30Z is 2026-11-05 07:30 in Manila.
const now = new Date("2026-11-04T23:30:00Z")

describe("manila-date-bounds", () => {
	it("uses the Manila wall clock", () => {
		expect(manilaNowDateTimeLocal(now)).toBe("2026-11-05T07:30")
		expect(manilaTodayKey(now)).toBe("2026-11-05")
	})
	it("flags future dates only", () => {
		expect(isFutureDateKey("2026-11-05", now)).toBe(false)
		expect(isFutureDateKey("2026-11-04", now)).toBe(false)
		expect(isFutureDateKey("2026-11-20", now)).toBe(true)
		expect(isFutureDateKey("", now)).toBe(false)
	})
	it("flags future date-times", () => {
		expect(isFutureManilaDateTime("2026-11-05", "07:30", now)).toBe(false)
		expect(isFutureManilaDateTime("2026-11-05", "07:31", now)).toBe(true)
	})
	it("flags past appointment times, including earlier today", () => {
		expect(isPastDateTimeLocal("2026-10-13T08:59", now)).toBe(true)
		expect(isPastDateTimeLocal("2026-11-05T07:29", now)).toBe(true)
		expect(isPastDateTimeLocal("2026-11-05T07:30", now)).toBe(false)
		expect(isPastDateTimeLocal("2026-11-05T09:00", now)).toBe(false)
	})
})

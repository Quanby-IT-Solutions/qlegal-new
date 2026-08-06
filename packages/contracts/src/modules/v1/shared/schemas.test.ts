import { describe, expect, it } from "vitest"

import { compareCalendarYmd, isCalendarYmd, OptionalPhoneSchema } from "./schemas.js"

describe("isCalendarYmd", () => {
	it("accepts real calendar dates", () => {
		expect(isCalendarYmd("2026-07-22")).toBe(true)
		expect(isCalendarYmd("2024-02-29")).toBe(true)
		expect(isCalendarYmd("2000-01-01")).toBe(true)
	})

	it("rejects non YYYY-MM-DD shapes", () => {
		expect(isCalendarYmd("")).toBe(false)
		expect(isCalendarYmd("2026/07/22")).toBe(false)
		expect(isCalendarYmd("26-07-22")).toBe(false)
		expect(isCalendarYmd("2026-7-22")).toBe(false)
		expect(isCalendarYmd("not-a-date")).toBe(false)
	})

	it("rejects impossible calendar dates", () => {
		expect(isCalendarYmd("2025-02-29")).toBe(false)
		expect(isCalendarYmd("2026-13-01")).toBe(false)
		expect(isCalendarYmd("2026-00-10")).toBe(false)
		expect(isCalendarYmd("2026-04-31")).toBe(false)
	})
})

describe("compareCalendarYmd", () => {
	it("orders dates lexicographically", () => {
		expect(compareCalendarYmd("2026-01-01", "2026-01-02")).toBeLessThan(0)
		expect(compareCalendarYmd("2026-12-31", "2026-01-01")).toBeGreaterThan(0)
		expect(compareCalendarYmd("2026-07-22", "2026-07-22")).toBe(0)
	})
})

describe("OptionalPhoneSchema", () => {
	it("accepts empty and formatted phone numbers", () => {
		expect(OptionalPhoneSchema.safeParse("").success).toBe(true)
		expect(OptionalPhoneSchema.safeParse("+63 917 123 4567").success).toBe(true)
		expect(OptionalPhoneSchema.safeParse("09171234567").success).toBe(true)
		expect(OptionalPhoneSchema.safeParse("+639171234567").success).toBe(true)
	})

	it("rejects letters and too-short numbers", () => {
		expect(OptionalPhoneSchema.safeParse("call-me-now").success).toBe(false)
		expect(OptionalPhoneSchema.safeParse("0917ABC4567").success).toBe(false)
		expect(OptionalPhoneSchema.safeParse("12345").success).toBe(false)
	})
})

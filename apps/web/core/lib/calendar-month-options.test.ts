import { describe, expect, it } from "vitest"

import {
	buildCalendarMonthKeys,
	currentManilaMonthKey,
	shiftMonthKey,
} from "@/core/lib/calendar-month-options"

const NOV_5_2026 = new Date("2026-11-05T07:00:00+08:00")

describe("calendar month options", () => {
	it("uses the Manila month even when UTC is still the previous month", () => {
		expect(currentManilaMonthKey(new Date("2026-10-31T17:00:00Z"))).toBe("2026-11")
	})

	it("shifts across year boundaries", () => {
		expect(shiftMonthKey("2026-01", -1)).toBe("2025-12")
		expect(shiftMonthKey("2025-12", 1)).toBe("2026-01")
	})

	it("includes empty months like October when only November has data", () => {
		const keys = buildCalendarMonthKeys(["2026-11"], { now: NOV_5_2026 })
		expect(keys[0]).toBe("2026-11")
		expect(keys[1]).toBe("2026-10")
		expect(keys).toHaveLength(12)
		expect(keys.at(-1)).toBe("2025-12")
	})

	it("extends back to the earliest record with no gaps", () => {
		const keys = buildCalendarMonthKeys(["2024-03", "2026-11"], { now: NOV_5_2026 })
		expect(keys.at(-1)).toBe("2024-03")
		expect(keys).toHaveLength(33)
		expect(new Set(keys).size).toBe(keys.length)
	})

	it("never lists months after the current month", () => {
		const keys = buildCalendarMonthKeys(["2027-02", "bad"], { now: NOV_5_2026 })
		expect(keys[0]).toBe("2026-11")
		expect(keys.every(key => key <= "2026-11")).toBe(true)
	})
})

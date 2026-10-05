import { describe, expect, it } from "@jest/globals"

import {
	defaultBusinessHourTimes,
	defaultWeeklyAvailability,
	effectiveAvailabilityForOpenSlots,
	mergeAvailabilityMaps,
	normalizeAvailabilityMap,
	normalizeWeeklyAvailability,
	resolveAvailabilityDaysForRange,
	toDateKeyInTimeZone,
} from "./enp-availability"
import { generateEnpOpenSlots } from "./enp-open-slots"

describe("enp availability", () => {
	it("toDateKeyInTimeZone matches calendar date in zone", () => {
		const instant = Date.parse("2026-09-21T18:00:00.000Z")
		expect(toDateKeyInTimeZone(new Date(instant), "Asia/Manila")).toBe("2026-09-22")
		expect(toDateKeyInTimeZone(new Date(instant), "UTC")).toBe("2026-09-21")
	})

	it("defaults weekdays to 09:00–16:30 business hours", () => {
		const times = defaultBusinessHourTimes()
		expect(times[0]).toBe("09:00")
		expect(times.at(-1)).toBe("16:30")
		expect(times).toHaveLength(16)
	})

	it("merges saved days over defaults", () => {
		const days = resolveAvailabilityDaysForRange({
			configured: true,
			saved: { "2026-09-22": ["10:00", "10:30"] },
			fromDate: "2026-09-22",
			toDate: "2026-09-22",
		})
		expect(days["2026-09-22"]).toEqual(["10:00", "10:30"])
	})

	it("applies a weekly schedule to every matching weekday over saved dates", () => {
		const weekly = normalizeWeeklyAvailability({
			"1": ["09:00", "09:30"],
			"3": ["13:00"],
		})
		// 2026-10-05 and 2026-10-12 are Mondays; 2026-10-06 is a Tuesday.
		const days = resolveAvailabilityDaysForRange({
			configured: true,
			saved: { "2026-10-05": ["15:00"] },
			fromDate: "2026-10-05",
			toDate: "2026-10-12",
			weekly,
		})
		expect(days["2026-10-05"]).toEqual(["09:00", "09:30"])
		expect(days["2026-10-12"]).toEqual(["09:00", "09:30"])
		expect(days["2026-10-06"]).toEqual([])
		expect(days["2026-10-07"]).toEqual(["13:00"])
	})

	it("defaults the weekly template to weekday business hours", () => {
		const weekly = defaultWeeklyAvailability()
		expect(weekly["0"]).toEqual([])
		expect(weekly["6"]).toEqual([])
		expect(weekly["1"]).toEqual(defaultBusinessHourTimes())
		expect(normalizeWeeklyAvailability(null)).toBeNull()
	})

	it("keeps empty saved days unavailable", () => {
		const days = effectiveAvailabilityForOpenSlots({ "2026-09-22": [] }, "2026-09-22", "2026-09-22")
		expect(days["2026-09-22"]).toEqual([])
	})

	it("normalizes dirty availability payloads", () => {
		expect(
			normalizeAvailabilityMap({
				"2026-09-22": ["09:00", "bad", "09:00", "09:30"],
				"nope": ["10:00"],
			})
		).toEqual({ "2026-09-22": ["09:00", "09:30"] })
	})

	it("mergeAvailabilityMaps overwrites dates", () => {
		expect(mergeAvailabilityMaps({ "2026-09-22": ["09:00"] }, { "2026-09-22": ["11:00"] })).toEqual(
			{ "2026-09-22": ["11:00"] }
		)
	})

	it("generateEnpOpenSlots respects custom availability", () => {
		const fromMs = Date.parse("2026-09-22T00:00:00+08:00")
		const toMs = Date.parse("2026-09-23T00:00:00+08:00")
		const slots = generateEnpOpenSlots({
			fromMs,
			toMs,
			nowMs: fromMs - 60_000,
			timeZone: "Asia/Manila",
			availableByDate: { "2026-09-22": ["10:00"] },
		})
		expect(slots).toHaveLength(1)
		expect(
			new Date(slots[0]!).toLocaleString("en-US", {
				timeZone: "Asia/Manila",
				hour: "2-digit",
				minute: "2-digit",
				hourCycle: "h23",
			})
		).toContain("10:00")
	})
})

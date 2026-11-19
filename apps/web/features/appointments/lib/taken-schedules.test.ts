import { describe, expect, it } from "vitest"

import {
	formatBusyHoldRange,
	manilaDateKeyFromIso,
	scheduledAtOverlapsBusyHolds,
} from "./taken-schedules"

describe("manilaDateKeyFromIso", () => {
	it("converts a UTC ISO to the Manila calendar day", () => {
		expect(manilaDateKeyFromIso("2026-11-16T17:30:00.000Z")).toBe("2026-11-17")
	})

	it("returns empty for missing or invalid values", () => {
		expect(manilaDateKeyFromIso(null)).toBe("")
		expect(manilaDateKeyFromIso("not-a-date")).toBe("")
	})
})

describe("formatBusyHoldRange", () => {
	it("collapses a shared meridiem into a compact range", () => {
		expect(
			formatBusyHoldRange({
				start: "2026-11-16T17:00:00.000Z",
				end: "2026-11-16T18:00:00.000Z",
			})
		).toMatch(/1:00\s*[–-]\s*2:00\s*AM/i)
	})
})

describe("scheduledAtOverlapsBusyHolds", () => {
	const holds = [
		{
			start: "2026-11-16T17:00:00.000Z", // 1:00–2:00 AM Manila
			end: "2026-11-16T18:00:00.000Z",
		},
	]

	it("flags a typed start that lands inside a taken window", () => {
		expect(scheduledAtOverlapsBusyHolds("2026-11-16T17:30:00.000Z", holds, 60)).toBe(true)
	})

	it("flags a typed start whose hold would overrun into a taken window", () => {
		expect(scheduledAtOverlapsBusyHolds("2026-11-16T16:30:00.000Z", holds, 60)).toBe(true)
	})

	it("allows a start that begins when the taken window ends", () => {
		expect(scheduledAtOverlapsBusyHolds("2026-11-16T18:00:00.000Z", holds, 60)).toBe(false)
	})
})

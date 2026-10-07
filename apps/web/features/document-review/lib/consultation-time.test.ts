import { describe, expect, it } from "vitest"

import { consultationSlotOrNull, nextWholeHourIso } from "./consultation-time"

describe("consultation time (PAL-88)", () => {
	const now = new Date("2026-10-07T03:41:20.000Z")

	it("defaults to the next whole hour", () => {
		expect(nextWholeHourIso(now)).toBe("2026-10-07T04:00:00.000Z")
	})

	it("accepts a future time, normalised to ISO", () => {
		expect(consultationSlotOrNull("2026-10-09T07:00:00Z", now)).toBe("2026-10-09T07:00:00.000Z")
	})

	it("refuses a past, current, empty or unreadable time", () => {
		expect(consultationSlotOrNull("2026-10-06T07:00:00Z", now)).toBeNull()
		expect(consultationSlotOrNull(now.toISOString(), now)).toBeNull()
		expect(consultationSlotOrNull("", now)).toBeNull()
		expect(consultationSlotOrNull("not a date", now)).toBeNull()
	})
})

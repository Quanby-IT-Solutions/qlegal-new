import { afterEach, describe, expect, it, vi } from "vitest"

import {
	formatRegistryDateTime,
	formatRegistryShortDate,
	REGISTRY_TIME_ZONE,
} from "./format-registry-date-time"

afterEach(() => {
	vi.unstubAllEnvs()
})

// 2026-10-21T17:30Z is 22 October 01:30 in Manila, but 21 October 10:30 AM in Los Angeles.
const INSTANT = "2026-10-21T17:30:00.000Z"

describe("registry detail date and time (QUA-622)", () => {
	it("is Asia/Manila", () => {
		expect(REGISTRY_TIME_ZONE).toBe("Asia/Manila")
	})

	it("shows the same Manila time whatever the TZ environment is", () => {
		const seen = new Set<string>()
		const seenDates = new Set<string>()
		for (const tz of [
			"UTC",
			"America/Los_Angeles",
			"Asia/Tokyo",
			"Pacific/Kiritimati",
			"Asia/Manila",
		]) {
			vi.stubEnv("TZ", tz)
			seen.add(formatRegistryDateTime(INSTANT))
			seenDates.add(formatRegistryShortDate(INSTANT))
		}
		expect([...seen]).toHaveLength(1)
		expect([...seenDates]).toHaveLength(1)
		const [text] = [...seen]
		expect(text).toContain("22")
		expect(text).toMatch(/0?1:30/)
		expect([...seenDates][0]).toContain("22")
	})

	it("returns the input unchanged when it is not a date", () => {
		expect(formatRegistryDateTime("not a date")).toBe("not a date")
		expect(formatRegistryShortDate("not a date")).toBe("not a date")
	})
})

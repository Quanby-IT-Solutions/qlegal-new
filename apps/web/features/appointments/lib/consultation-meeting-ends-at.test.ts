import { describe, expect, it } from "vitest"

import { consultationMeetingEndsAt } from "./consultation-meeting-ends-at"

describe("consultationMeetingEndsAt", () => {
	it("adds duration minutes to session start", () => {
		expect(consultationMeetingEndsAt("2026-11-01T10:00:00.000Z", 30)).toBe(
			"2026-11-01T10:30:00.000Z"
		)
		expect(consultationMeetingEndsAt("2026-11-01T10:00:00.000Z", 90)).toBe(
			"2026-11-01T11:30:00.000Z"
		)
	})

	it("returns null when inputs are missing or invalid", () => {
		expect(consultationMeetingEndsAt(null, 30)).toBeNull()
		expect(consultationMeetingEndsAt(undefined, 30)).toBeNull()
		expect(consultationMeetingEndsAt("2026-11-01T10:00:00.000Z", null)).toBeNull()
		expect(consultationMeetingEndsAt("2026-11-01T10:00:00.000Z", undefined)).toBeNull()
		expect(consultationMeetingEndsAt("2026-11-01T10:00:00.000Z", 0)).toBeNull()
		expect(consultationMeetingEndsAt("2026-11-01T10:00:00.000Z", -15)).toBeNull()
		expect(consultationMeetingEndsAt("not-a-date", 30)).toBeNull()
	})
})

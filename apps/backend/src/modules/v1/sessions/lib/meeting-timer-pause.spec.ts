import { meetingEndsAtAfterPauseResume, meetingRemainingMs } from "./meeting-timer-pause"

describe("meetingEndsAtAfterPauseResume", () => {
	it("extends the end time by the pause duration", () => {
		const meetingEndsAt = new Date("2026-07-10T16:30:00Z")
		const pausedAt = new Date("2026-07-10T16:10:00Z")
		const resumedAt = new Date("2026-07-10T16:15:00Z")
		expect(
			meetingEndsAtAfterPauseResume({ meetingEndsAt, pausedAt, resumedAt })?.toISOString()
		).toBe("2026-07-10T16:35:00.000Z")
	})

	it("returns null when there is no end time", () => {
		expect(
			meetingEndsAtAfterPauseResume({
				meetingEndsAt: null,
				pausedAt: new Date("2026-07-10T16:10:00Z"),
				resumedAt: new Date("2026-07-10T16:15:00Z"),
			})
		).toBeNull()
	})

	it("does not move the end time backward when clocks are inverted", () => {
		const meetingEndsAt = new Date("2026-07-10T16:30:00Z")
		const pausedAt = new Date("2026-07-10T16:15:00Z")
		const resumedAt = new Date("2026-07-10T16:10:00Z")
		expect(
			meetingEndsAtAfterPauseResume({ meetingEndsAt, pausedAt, resumedAt })?.toISOString()
		).toBe(meetingEndsAt.toISOString())
	})

	it("credits a full day-long pause with no max cap (unlimited freeze)", () => {
		const meetingEndsAt = new Date("2026-07-10T16:30:00Z")
		const pausedAt = new Date("2026-07-10T16:10:00Z")
		const resumedAt = new Date("2026-07-11T16:10:00Z")
		expect(
			meetingEndsAtAfterPauseResume({ meetingEndsAt, pausedAt, resumedAt })?.toISOString()
		).toBe("2026-07-11T16:30:00.000Z")
	})
})

describe("meetingRemainingMs", () => {
	it("uses now when the meeting is not paused", () => {
		expect(
			meetingRemainingMs({
				meetingEndsAtMs: Date.parse("2026-07-10T16:30:00Z"),
				nowMs: Date.parse("2026-07-10T16:20:00Z"),
				pausedAtMs: null,
			})
		).toBe(10 * 60_000)
	})

	it("freezes at the pause instant", () => {
		expect(
			meetingRemainingMs({
				meetingEndsAtMs: Date.parse("2026-07-10T16:30:00Z"),
				nowMs: Date.parse("2026-07-10T16:25:00Z"),
				pausedAtMs: Date.parse("2026-07-10T16:10:00Z"),
			})
		).toBe(20 * 60_000)
	})
})

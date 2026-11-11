import { resumeDeadlineAfterHold } from "./government-id-intake-hold-deadline"

describe("resumeDeadlineAfterHold", () => {
	const now = new Date("2026-11-20T04:00:00.000Z")
	const windowMs = 60 * 60 * 1000

	it("adds the held duration when the deadline is still ahead", () => {
		const previous = new Date("2026-11-20T05:00:00.000Z")
		const next = resumeDeadlineAfterHold(previous, 2 * 60 * 60 * 1000, now, windowMs)
		expect(next?.toISOString()).toBe("2026-11-20T07:00:00.000Z")
	})

	it("restarts the window instead of leaving a deadline that would cancel immediately", () => {
		const previous = new Date("2026-11-18T00:00:00.000Z")
		const next = resumeDeadlineAfterHold(previous, 60 * 60 * 1000, now, windowMs)
		expect(next?.toISOString()).toBe("2026-11-20T05:00:00.000Z")
	})

	it("leaves an open-ended quote alone", () => {
		expect(resumeDeadlineAfterHold(null, 1000, now, windowMs)).toBeNull()
	})
})

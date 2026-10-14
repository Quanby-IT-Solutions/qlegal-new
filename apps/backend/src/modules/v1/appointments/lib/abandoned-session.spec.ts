import {
	ABANDONED_SESSION_GRACE_MINUTES,
	abandonedSessionCutoff,
	isPastAbandonedLimit,
} from "./abandoned-session"
import { scheduledSessionEnd } from "./compute-can-start"

describe("scheduledSessionEnd", () => {
	const scheduledAt = new Date("2026-10-09T04:00:00.000Z")

	it("is scheduledAt + durationMinutes, the same end computeCanStart uses", () => {
		expect(scheduledSessionEnd(scheduledAt, 45).toISOString()).toBe("2026-10-09T04:45:00.000Z")
	})

	it.each([0, -5, null, undefined, Number.NaN])(
		"falls back to the 60 minute schema default for duration %p",
		duration => {
			expect(scheduledSessionEnd(scheduledAt, duration as number).toISOString()).toBe(
				"2026-10-09T05:00:00.000Z"
			)
		}
	)
})

describe("isPastAbandonedLimit", () => {
	const scheduledAt = new Date("2026-10-09T04:00:00.000Z")
	const args = { scheduledAt, durationMinutes: 60 } // ends 05:00

	it("uses a one hour grace", () => {
		expect(ABANDONED_SESSION_GRACE_MINUTES).toBe(60)
		expect(abandonedSessionCutoff(new Date("2026-10-09T06:00:00.000Z")).toISOString()).toBe(
			"2026-10-09T05:00:00.000Z"
		)
	})

	it("is false within the hour after the scheduled end, and at the exact boundary", () => {
		expect(isPastAbandonedLimit(args, new Date("2026-10-09T05:30:00.000Z"))).toBe(false)
		expect(isPastAbandonedLimit(args, new Date("2026-10-09T06:00:00.000Z"))).toBe(false)
	})

	it("is true once more than one hour past the scheduled end", () => {
		expect(isPastAbandonedLimit(args, new Date("2026-10-09T06:00:01.000Z"))).toBe(true)
	})

	it("is false before the scheduled end", () => {
		expect(isPastAbandonedLimit(args, new Date("2026-10-09T04:30:00.000Z"))).toBe(false)
	})

	it("uses the documented fallback when the row has no usable duration", () => {
		expect(
			isPastAbandonedLimit(
				{ scheduledAt, durationMinutes: null },
				new Date("2026-10-09T06:00:01.000Z")
			)
		).toBe(true)
		expect(
			isPastAbandonedLimit(
				{ scheduledAt, durationMinutes: null },
				new Date("2026-10-09T05:59:00.000Z")
			)
		).toBe(false)
	})
})

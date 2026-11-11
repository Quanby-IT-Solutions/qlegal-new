import { renRescheduleLeftoverMinutes } from "./ren-reschedule-leftover-minutes"

describe("renRescheduleLeftoverMinutes", () => {
	const now = new Date("2026-11-11T07:00:00.000Z")

	it("ceils partial remaining minutes", () => {
		expect(
			renRescheduleLeftoverMinutes({
				meetingEndsAt: new Date("2026-11-11T07:01:30.000Z"),
				now,
				fallbackDurationMinutes: 30,
			})
		).toBe(2)
	})

	it("returns exact whole minutes", () => {
		expect(
			renRescheduleLeftoverMinutes({
				meetingEndsAt: "2026-11-11T07:15:00.000Z",
				now,
				fallbackDurationMinutes: 30,
			})
		).toBe(15)
	})

	it("returns 1 when the live timer already expired", () => {
		expect(
			renRescheduleLeftoverMinutes({
				meetingEndsAt: new Date("2026-11-11T06:59:00.000Z"),
				now,
				fallbackDurationMinutes: 30,
			})
		).toBe(1)
	})

	it("falls back to booked duration when meetingEndsAt is missing", () => {
		expect(
			renRescheduleLeftoverMinutes({
				meetingEndsAt: null,
				now,
				fallbackDurationMinutes: 60,
			})
		).toBe(60)
	})

	it("floors invalid fallback duration to 1", () => {
		expect(
			renRescheduleLeftoverMinutes({
				meetingEndsAt: undefined,
				now,
				fallbackDurationMinutes: 0,
			})
		).toBe(1)
	})
})

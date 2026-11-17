import {
	billableMinutesFromDateRange,
	totalEgressBillableMinutes,
} from "./livekit-billable-minutes"

const at = (time: string) => new Date(`2026-11-14T${time}.000Z`)

describe("totalEgressBillableMinutes", () => {
	it("is the current segment alone when nothing was banked (the old behavior)", () => {
		expect(
			totalEgressBillableMinutes({
				priorMinutes: 0,
				startedAt: at("01:00:00"),
				stoppedAt: at("01:10:00"),
			})
		).toBe(10)
	})

	it("adds every banked segment to the current one, each rounded up on its own", () => {
		// Banked: 10 min + 6 min (5 min 30 s rounded up). Current: 3 min 1 s -> 4.
		expect(
			totalEgressBillableMinutes({
				priorMinutes: 16,
				startedAt: at("02:00:00"),
				stoppedAt: at("02:03:01"),
			})
		).toBe(16 + billableMinutesFromDateRange(at("02:00:00"), at("02:03:01")))
	})

	it("counts only the banked minutes while the current segment has no start or no stop", () => {
		expect(totalEgressBillableMinutes({ priorMinutes: 12, startedAt: null, stoppedAt: null })).toBe(
			12
		)
		expect(
			totalEgressBillableMinutes({ priorMinutes: 12, startedAt: at("01:00:00"), stoppedAt: null })
		).toBe(12)
	})

	it("treats a missing or invalid banked value as 0", () => {
		expect(
			totalEgressBillableMinutes({ priorMinutes: undefined, startedAt: null, stoppedAt: null })
		).toBe(0)
		expect(totalEgressBillableMinutes({ priorMinutes: -5, startedAt: null, stoppedAt: null })).toBe(
			0
		)
	})

	it("does not go negative when the stop is before the start", () => {
		expect(
			totalEgressBillableMinutes({
				priorMinutes: 3,
				startedAt: at("01:10:00"),
				stoppedAt: at("01:00:00"),
			})
		).toBe(3)
	})
})

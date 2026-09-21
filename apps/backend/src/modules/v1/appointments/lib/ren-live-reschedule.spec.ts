import { analyzeRenLiveReschedule } from "./ren-live-reschedule"

describe("analyzeRenLiveReschedule", () => {
	const t1 = "2026-09-11T08:00:00.000Z"
	const t2 = "2026-09-12T08:00:00.000Z"

	it("treats confirmed parent with confirmed children as not live", () => {
		const result = analyzeRenLiveReschedule({
			parentStatus: "confirmed",
			children: [
				{
					id: "c1",
					status: "confirmed",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: t1 },
						{ role: "principal", scheduledAt: t1 },
					],
				},
			],
			nextNonEnpSlots: [{ role: "principal", scheduledAt: t2 }],
		})
		expect(result).toEqual({ wasLive: false, liveChildIds: [], error: null })
	})

	it("flags parent in_session as live even without child time changes", () => {
		const result = analyzeRenLiveReschedule({
			parentStatus: "in_session",
			children: [
				{
					id: "c1",
					status: "confirmed",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: t1 },
						{ role: "principal", scheduledAt: t1 },
					],
				},
			],
			nextNonEnpSlots: [{ role: "principal", scheduledAt: t1 }],
		})
		expect(result).toEqual({ wasLive: true, liveChildIds: [], error: null })
	})

	it("allows rescheduling an in_session child and collects its id", () => {
		const result = analyzeRenLiveReschedule({
			parentStatus: "confirmed",
			children: [
				{
					id: "c-live",
					status: "in_session",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: t1 },
						{ role: "principal", scheduledAt: t1 },
					],
				},
			],
			nextNonEnpSlots: [{ role: "principal", scheduledAt: t2 }],
		})
		expect(result).toEqual({ wasLive: true, liveChildIds: ["c-live"], error: null })
	})

	it("rejects time changes on ended children", () => {
		const result = analyzeRenLiveReschedule({
			parentStatus: "confirmed",
			children: [
				{
					id: "c-ended",
					status: "ended",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: t1 },
						{ role: "witness", scheduledAt: t1 },
					],
				},
			],
			nextNonEnpSlots: [{ role: "witness", scheduledAt: t2 }],
		})
		expect(result.error).toMatch(/already ended/i)
		expect(result.wasLive).toBe(false)
	})
})

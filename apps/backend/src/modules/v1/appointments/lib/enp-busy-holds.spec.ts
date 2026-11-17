import {
	buildEnpBusyHoldIntervals,
	manilaDateKeyWindowMs,
} from "./enp-busy-holds"

describe("manilaDateKeyWindowMs", () => {
	it("returns a 24h half-open window for a Manila calendar day", () => {
		const window = manilaDateKeyWindowMs("2026-11-17")
		expect(window).not.toBeNull()
		expect(new Date(window!.fromMs).toISOString()).toBe("2026-11-16T16:00:00.000Z")
		expect(new Date(window!.toMs).toISOString()).toBe("2026-11-17T16:00:00.000Z")
	})

	it("rejects invalid date keys", () => {
		expect(manilaDateKeyWindowMs("11-17-2026")).toBeNull()
		expect(manilaDateKeyWindowMs("")).toBeNull()
	})
})

describe("buildEnpBusyHoldIntervals", () => {
	const dayA = manilaDateKeyWindowMs("2026-11-17")!
	const dayB = manilaDateKeyWindowMs("2026-11-18")!

	it("scopes holds to the requested day", () => {
		const holds = buildEnpBusyHoldIntervals({
			fromMs: dayA.fromMs,
			toMs: dayA.toMs,
			bookedHolds: [
				{
					start: "2026-11-16T17:00:00.000Z", // Nov 17 01:00 Manila
					holdMinutes: 60,
					sessionMode: "remote",
				},
				{
					start: "2026-11-17T17:00:00.000Z", // Nov 18 01:00 Manila
					holdMinutes: 60,
					sessionMode: "remote",
				},
			],
		})
		expect(holds).toEqual([
			{ start: "2026-11-16T17:00:00.000Z", end: "2026-11-16T18:00:00.000Z" },
		])

		const nextDay = buildEnpBusyHoldIntervals({
			fromMs: dayB.fromMs,
			toMs: dayB.toMs,
			bookedHolds: [
				{
					start: "2026-11-16T17:00:00.000Z",
					holdMinutes: 60,
					sessionMode: "remote",
				},
				{
					start: "2026-11-17T17:00:00.000Z",
					holdMinutes: 60,
					sessionMode: "remote",
				},
			],
		})
		expect(nextDay).toEqual([
			{ start: "2026-11-17T17:00:00.000Z", end: "2026-11-17T18:00:00.000Z" },
		])
	})

	it("filters notarization holds by session lane", () => {
		const bookedHolds = [
			{
				start: "2026-11-16T17:00:00.000Z",
				holdMinutes: 60,
				sessionMode: "remote" as const,
			},
			{
				start: "2026-11-16T19:00:00.000Z",
				holdMinutes: 60,
				sessionMode: "in_person" as const,
			},
			{
				start: "2026-11-16T21:00:00.000Z",
				holdMinutes: 60,
				inclusiveEnd: true,
			},
		]

		expect(
			buildEnpBusyHoldIntervals({
				fromMs: dayA.fromMs,
				toMs: dayA.toMs,
				bookedHolds,
				sessionMode: "remote",
			})
		).toEqual([
			{ start: "2026-11-16T17:00:00.000Z", end: "2026-11-16T18:00:00.000Z" },
			{ start: "2026-11-16T21:00:00.000Z", end: "2026-11-16T22:00:00.000Z" },
		])

		expect(
			buildEnpBusyHoldIntervals({
				fromMs: dayA.fromMs,
				toMs: dayA.toMs,
				bookedHolds,
				sessionMode: "in_person",
			})
		).toEqual([
			{ start: "2026-11-16T19:00:00.000Z", end: "2026-11-16T20:00:00.000Z" },
			{ start: "2026-11-16T21:00:00.000Z", end: "2026-11-16T22:00:00.000Z" },
		])
	})

	it("merges overlapping QLegal holds and Google busy periods", () => {
		const holds = buildEnpBusyHoldIntervals({
			fromMs: dayA.fromMs,
			toMs: dayA.toMs,
			bookedHolds: [
				{
					start: "2026-11-16T17:00:00.000Z",
					holdMinutes: 60,
					sessionMode: "remote",
				},
			],
			googleBusy: [
				{
					start: "2026-11-16T17:30:00.000Z",
					end: "2026-11-16T18:30:00.000Z",
				},
			],
		})
		expect(holds).toEqual([
			{ start: "2026-11-16T17:00:00.000Z", end: "2026-11-16T18:30:00.000Z" },
		])
	})

	it("ignores Google busy for IEN so REN calendar events do not block", () => {
		const holds = buildEnpBusyHoldIntervals({
			fromMs: dayA.fromMs,
			toMs: dayA.toMs,
			bookedHolds: [
				{
					start: "2026-11-16T17:00:00.000Z",
					holdMinutes: 60,
					sessionMode: "in_person",
				},
			],
			googleBusy: [
				{
					start: "2026-11-16T17:00:00.000Z",
					end: "2026-11-16T18:00:00.000Z",
				},
			],
			sessionMode: "in_person",
		})
		expect(holds).toEqual([
			{ start: "2026-11-16T17:00:00.000Z", end: "2026-11-16T18:00:00.000Z" },
		])
	})

	it("clips holds that start before the day and spill into it", () => {
		const holds = buildEnpBusyHoldIntervals({
			fromMs: dayA.fromMs,
			toMs: dayA.toMs,
			bookedHolds: [
				{
					// Nov 16 23:30 Manila → spills 30 min into Nov 17
					start: "2026-11-16T15:30:00.000Z",
					holdMinutes: 60,
					sessionMode: "remote",
				},
			],
		})
		expect(holds).toEqual([
			{ start: "2026-11-16T16:00:00.000Z", end: "2026-11-16T16:30:00.000Z" },
		])
	})
})

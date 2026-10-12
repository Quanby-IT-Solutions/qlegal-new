import {
	ENP_BUSINESS_HOUR_END,
	ENP_BUSINESS_HOUR_START,
	ENP_OPEN_SLOT_DURATION_MINUTES,
	ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE,
	firstHeldClash,
	generateEnpOpenSlots,
	heldPeriods,
	resolveEnpOpenSlotsTimeZone,
	resolveOpenSlotsWindow,
} from "./enp-open-slots"

describe("generateEnpOpenSlots", () => {
	const manilaMondayMorning = Date.parse("2026-09-21T01:00:00.000Z") // Mon 09:00 Asia/Manila

	it("returns weekday morning slots and skips busy intervals", () => {
		const fromMs = manilaMondayMorning
		const toMs = fromMs + 3 * 60 * 60_000
		const slots = generateEnpOpenSlots({
			fromMs,
			toMs,
			nowMs: fromMs - 60_000,
			timeZone: "Asia/Manila",
			busy: [
				{
					start: new Date(fromMs).toISOString(),
					end: new Date(fromMs + 30 * 60_000).toISOString(),
				},
			],
		})
		expect(slots[0]).toBe(new Date(fromMs + 30 * 60_000).toISOString())
		expect(slots.every(s => Date.parse(s) >= fromMs + 30 * 60_000)).toBe(true)
	})

	it("CON22-T01 a 90-minute booking blocks every slot it covers, not only its start", () => {
		const fromMs = manilaMondayMorning
		const toMs = fromMs + 4 * 60 * 60_000
		const at = (minutes: number) => new Date(fromMs + minutes * 60_000).toISOString()
		const slots = generateEnpOpenSlots({
			fromMs,
			toMs,
			nowMs: fromMs - 60_000,
			timeZone: "Asia/Manila",
			// 10:00 to 11:30 Manila
			busy: heldPeriods([{ start: at(60), durationMinutes: 90 }]),
		})
		expect(slots).toEqual(expect.arrayContaining([at(0), at(30), at(150)]))
		expect(slots).not.toContain(at(60))
		expect(slots).not.toContain(at(90))
		expect(slots).not.toContain(at(120))
	})

	it("skips weekend days", () => {
		const saturday = Date.parse("2026-09-19T01:00:00.000Z") // Sat 09:00 Manila
		const slots = generateEnpOpenSlots({
			fromMs: saturday,
			toMs: saturday + 8 * 60 * 60_000,
			nowMs: saturday - 60_000,
			timeZone: "Asia/Manila",
		})
		expect(slots).toEqual([])
	})

	it("falls back to Manila when timezone is invalid", () => {
		const fromMs = manilaMondayMorning
		const toMs = fromMs + 2 * 60 * 60_000
		const slots = generateEnpOpenSlots({
			fromMs,
			toMs,
			nowMs: fromMs - 60_000,
			timeZone: "Not/ARealZone",
		})
		expect(slots.length).toBeGreaterThan(0)
		expect(slots[0]).toBe(new Date(fromMs).toISOString())
	})

	it("respects business hour bounds", () => {
		expect(ENP_BUSINESS_HOUR_START).toBe(9)
		expect(ENP_BUSINESS_HOUR_END).toBe(17)
	})
})

describe("resolveEnpOpenSlotsTimeZone", () => {
	it("returns Manila for empty or invalid zones", () => {
		expect(resolveEnpOpenSlotsTimeZone("")).toBe(ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE)
		expect(resolveEnpOpenSlotsTimeZone("Nope/Zone")).toBe(ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE)
		expect(resolveEnpOpenSlotsTimeZone("Asia/Manila")).toBe("Asia/Manila")
	})
})

describe("resolveOpenSlotsWindow", () => {
	it("caps the window to 14 days", () => {
		const nowMs = Date.parse("2026-09-20T00:00:00.000Z")
		const { fromMs, toMs } = resolveOpenSlotsWindow({
			from: new Date(nowMs).toISOString(),
			to: new Date(nowMs + 40 * 24 * 60 * 60_000).toISOString(),
			nowMs,
		})
		expect(toMs - fromMs).toBe(14 * 24 * 60 * 60_000)
	})
})

describe("heldPeriods", () => {
	it("CON22-T02 holds each booking for its length, and one slot when it has none yet", () => {
		expect(
			heldPeriods([
				{ start: "2026-09-21T02:00:00.000Z", durationMinutes: 120 },
				{ start: new Date("2026-09-21T06:00:00.000Z"), durationMinutes: null },
				{ start: "not a time", durationMinutes: 60 },
			])
		).toEqual([
			{ start: "2026-09-21T02:00:00.000Z", end: "2026-09-21T04:00:00.000Z" },
			{
				start: "2026-09-21T06:00:00.000Z",
				end: new Date(
					Date.parse("2026-09-21T06:00:00.000Z") + ENP_OPEN_SLOT_DURATION_MINUTES * 60_000
				).toISOString(),
			},
		])
	})
})

describe("firstHeldClash", () => {
	const held = [{ start: "2026-09-21T02:00:00.000Z", end: "2026-09-21T03:30:00.000Z" }]

	it("CON22-T03 a time that starts inside a booking clashes", () => {
		const span = { start: "2026-09-21T03:00:00.000Z", end: "2026-09-21T04:00:00.000Z" }
		expect(firstHeldClash([span], held)).toEqual(span)
	})

	it("CON22-T04 a time that starts before a booking and runs into it clashes", () => {
		const span = { start: "2026-09-21T01:00:00.000Z", end: "2026-09-21T02:30:00.000Z" }
		expect(firstHeldClash([span], held)).toEqual(span)
	})

	it("CON22-T05 back to back is not a clash", () => {
		expect(
			firstHeldClash(
				[
					{ start: "2026-09-21T01:00:00.000Z", end: "2026-09-21T02:00:00.000Z" },
					{ start: "2026-09-21T03:30:00.000Z", end: "2026-09-21T04:00:00.000Z" },
				],
				held
			)
		).toBeNull()
	})
})

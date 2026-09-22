import {
	ENP_BUSINESS_HOUR_END,
	ENP_BUSINESS_HOUR_START,
	ENP_OPEN_SLOT_DURATION_MINUTES,
	ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE,
	generateEnpOpenSlots,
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

	it("excludes booked appointment starts", () => {
		const fromMs = manilaMondayMorning
		const toMs = fromMs + 2 * 60 * 60_000
		const booked = new Date(fromMs + ENP_OPEN_SLOT_DURATION_MINUTES * 60_000).toISOString()
		const slots = generateEnpOpenSlots({
			fromMs,
			toMs,
			nowMs: fromMs - 60_000,
			timeZone: "Asia/Manila",
			bookedStarts: [booked],
		})
		expect(slots).not.toContain(booked)
		expect(slots[0]).toBe(new Date(fromMs).toISOString())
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

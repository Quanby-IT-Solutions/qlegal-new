import {
	ENP_BUSINESS_HOUR_END,
	ENP_BUSINESS_HOUR_START,
	ENP_OPEN_SLOT_DURATION_MINUTES,
	ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE,
	generateEnpOpenSlots,
	notarizationSlotConflicts,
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

	it("holds a consultation from 10:30 through 11:30, so 11:30 cannot be booked", () => {
		const fromMs = Date.parse("2026-09-21T01:00:00.000Z") // Mon 09:00 Asia/Manila
		const bookedAt1030 = "2026-09-21T02:30:00.000Z"
		const slots = generateEnpOpenSlots({
			fromMs,
			toMs: fromMs + 4 * 60 * 60_000,
			nowMs: fromMs - 60_000,
			timeZone: "Asia/Manila",
			candidateHoldMinutes: 60,
			candidateInclusiveEnd: true,
			bookedHolds: [{ start: bookedAt1030, holdMinutes: 60, inclusiveEnd: true }],
		})

		expect(slots).toContain("2026-09-21T01:00:00.000Z") // 09:00
		expect(slots).not.toContain("2026-09-21T01:30:00.000Z") // 09:30
		expect(slots).not.toContain("2026-09-21T02:00:00.000Z") // 10:00
		expect(slots).not.toContain(bookedAt1030) // 10:30
		expect(slots).not.toContain("2026-09-21T03:00:00.000Z") // 11:00
		expect(slots).not.toContain("2026-09-21T03:30:00.000Z") // 11:30
		expect(slots).toContain("2026-09-21T04:00:00.000Z") // 12:00
	})

	it("blocks a notarization start that lands on a consultation's end time", () => {
		const fromMs = Date.parse("2026-09-21T01:00:00.000Z")
		const slots = generateEnpOpenSlots({
			fromMs,
			toMs: fromMs + 4 * 60 * 60_000,
			nowMs: fromMs - 60_000,
			timeZone: "Asia/Manila",
			bookedHolds: [{ start: "2026-09-21T02:30:00.000Z", holdMinutes: 60, inclusiveEnd: true }],
		})

		expect(slots).toContain("2026-09-21T02:00:00.000Z") // 10:00, ends as the consultation starts
		expect(slots).not.toContain("2026-09-21T03:00:00.000Z") // 11:00
		expect(slots).not.toContain("2026-09-21T03:30:00.000Z") // 11:30
		expect(slots).toContain("2026-09-21T04:00:00.000Z") // 12:00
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

	it("holds a notarization from 10:00 for 60 minutes (half-open), so 11:00 can be booked", () => {
		const fromMs = Date.parse("2026-09-21T01:00:00.000Z") // Mon 09:00 Asia/Manila
		const bookedAt1000 = "2026-09-21T02:00:00.000Z" // 10:00
		const slots = generateEnpOpenSlots({
			fromMs,
			toMs: fromMs + 4 * 60 * 60_000,
			nowMs: fromMs - 60_000,
			timeZone: "Asia/Manila",
			bookedHolds: [{ start: bookedAt1000, holdMinutes: 60, inclusiveEnd: false }],
		})

		expect(slots).toContain("2026-09-21T01:00:00.000Z") // 09:00
		expect(slots).toContain("2026-09-21T01:30:00.000Z") // 09:30
		expect(slots).not.toContain(bookedAt1000) // 10:00
		expect(slots).not.toContain("2026-09-21T02:30:00.000Z") // 10:30
		expect(slots).toContain("2026-09-21T03:00:00.000Z") // 11:00
	})

	it("holds a notarization from 10:00 for 120 minutes (half-open), so 12:00 can be booked", () => {
		const fromMs = Date.parse("2026-09-21T01:00:00.000Z") // Mon 09:00 Asia/Manila
		const bookedAt1000 = "2026-09-21T02:00:00.000Z" // 10:00
		const slots = generateEnpOpenSlots({
			fromMs,
			toMs: fromMs + 5 * 60 * 60_000,
			nowMs: fromMs - 60_000,
			timeZone: "Asia/Manila",
			bookedHolds: [{ start: bookedAt1000, holdMinutes: 120, inclusiveEnd: false }],
		})

		expect(slots).not.toContain(bookedAt1000) // 10:00
		expect(slots).not.toContain("2026-09-21T02:30:00.000Z") // 10:30
		expect(slots).not.toContain("2026-09-21T03:00:00.000Z") // 11:00
		expect(slots).not.toContain("2026-09-21T03:30:00.000Z") // 11:30
		expect(slots).toContain("2026-09-21T04:00:00.000Z") // 12:00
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

describe("notarizationSlotConflicts", () => {
	const bookedAt1000 = "2026-09-21T02:00:00.000Z" // 10:00 Asia/Manila

	it("blocks a start that lands inside a 60-minute notarization hold", () => {
		expect(
			notarizationSlotConflicts({
				starts: ["2026-09-21T02:30:00.000Z"], // 10:30
				holdMinutes: 30,
				bookedHolds: [{ start: bookedAt1000, holdMinutes: 60, inclusiveEnd: false }],
			})
		).toBe(true)
	})

	it("allows a start that begins when a half-open notarization hold ends", () => {
		expect(
			notarizationSlotConflicts({
				starts: ["2026-09-21T03:00:00.000Z"], // 11:00
				holdMinutes: 60,
				bookedHolds: [{ start: bookedAt1000, holdMinutes: 60, inclusiveEnd: false }],
			})
		).toBe(false)
	})

	it("blocks a longer candidate that would overrun into a later booking", () => {
		expect(
			notarizationSlotConflicts({
				starts: ["2026-09-21T01:30:00.000Z"], // 09:30 × 60 overlaps 10:00
				holdMinutes: 60,
				bookedHolds: [{ start: bookedAt1000, holdMinutes: 30, inclusiveEnd: false }],
			})
		).toBe(true)
	})

	it("blocks against a closed consultation hold that ends at the candidate start", () => {
		expect(
			notarizationSlotConflicts({
				starts: ["2026-09-21T03:00:00.000Z"], // 11:00
				holdMinutes: 30,
				bookedHolds: [{ start: bookedAt1000, holdMinutes: 60, inclusiveEnd: true }],
			})
		).toBe(true)
	})

	it("returns false when there are no booked holds", () => {
		expect(
			notarizationSlotConflicts({
				starts: [bookedAt1000],
				holdMinutes: 60,
				bookedHolds: [],
			})
		).toBe(false)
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

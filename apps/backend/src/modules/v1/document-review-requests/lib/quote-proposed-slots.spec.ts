import {
	normalizeQuoteProposedSlots,
	parseQuoteProposedSlotsForSend,
	resolveAcceptedQuoteSlot,
	resolveQuoteAppointmentPlaceholderSlot,
} from "./quote-proposed-slots"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

function futureIso(hoursFromNow: number): string {
	return new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString()
}

describe("normalizeQuoteProposedSlots", () => {
	it("returns empty array for non-arrays", () => {
		expect(normalizeQuoteProposedSlots(null)).toEqual([])
		expect(normalizeQuoteProposedSlots(undefined)).toEqual([])
		expect(normalizeQuoteProposedSlots("slot")).toEqual([])
		expect(normalizeQuoteProposedSlots({ 0: "a" })).toEqual([])
	})

	it("keeps only non-empty trimmed strings", () => {
		expect(
			normalizeQuoteProposedSlots(["  a  ", "", "   ", 1, null, "b", undefined, true])
		).toEqual(["  a  ", "b"])
	})
})

describe("parseQuoteProposedSlotsForSend", () => {
	it("always returns empty — timeslot offers were removed", () => {
		expect(parseQuoteProposedSlotsForSend()).toEqual([])
		expect(parseQuoteProposedSlotsForSend([])).toEqual([])
		expect(parseQuoteProposedSlotsForSend([futureIso(1), futureIso(2)])).toEqual([])
	})
})

describe("resolveQuoteAppointmentPlaceholderSlot", () => {
	it("returns now for instant booking", () => {
		const before = Date.now()
		const result = resolveQuoteAppointmentPlaceholderSlot({
			quoteProposedSlots: [futureIso(10)],
			quoteScheduledAt: null,
			proposedSlots: [futureIso(1)],
		})
		const after = Date.now()
		expect(result.getTime()).toBeGreaterThanOrEqual(before)
		expect(result.getTime()).toBeLessThanOrEqual(after)
	})

	it("prefers an already-locked quoteScheduledAt", () => {
		const scheduled = new Date(futureIso(8))
		const result = resolveQuoteAppointmentPlaceholderSlot({
			quoteProposedSlots: [],
			quoteScheduledAt: scheduled,
			proposedSlots: null,
		})
		expect(result).toEqual(scheduled)
	})
})

describe("resolveAcceptedQuoteSlot", () => {
	it("returns now when nothing is locked yet", () => {
		const before = Date.now()
		const result = resolveAcceptedQuoteSlot({
			quoteProposedSlots: [futureIso(2), futureIso(4)],
			quoteScheduledAt: null,
			proposedSlots: null,
		})
		const after = Date.now()
		expect(result.getTime()).toBeGreaterThanOrEqual(before)
		expect(result.getTime()).toBeLessThanOrEqual(after)
	})

	it("returns quoteScheduledAt when already locked (e.g. after payment)", () => {
		const scheduled = new Date(futureIso(7))
		const result = resolveAcceptedQuoteSlot({
			quoteProposedSlots: [],
			quoteScheduledAt: scheduled,
			proposedSlots: null,
		})
		expect(result).toEqual(scheduled)
	})

	it("ignores selectedSlot — timeslot selection was removed", () => {
		const before = Date.now()
		const result = resolveAcceptedQuoteSlot(
			{
				quoteProposedSlots: [],
				quoteScheduledAt: null,
				proposedSlots: null,
			},
			futureIso(9)
		)
		const after = Date.now()
		expect(result.getTime()).toBeGreaterThanOrEqual(before)
		expect(result.getTime()).toBeLessThanOrEqual(after)
	})
})

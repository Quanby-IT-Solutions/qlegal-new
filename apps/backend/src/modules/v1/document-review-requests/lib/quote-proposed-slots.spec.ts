import { ORPCError } from "@orpc/server"

import {
	normalizeQuoteProposedSlots,
	parseQuoteProposedSlotsForSend,
	QUOTE_PROPOSED_SLOT_COUNT,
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

function fiveFutureSlots(): string[] {
	return [1, 2, 3, 4, 5].map(h => futureIso(h))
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
	it("requires exactly five slots", () => {
		expect(() => parseQuoteProposedSlotsForSend(fiveFutureSlots().slice(0, 4))).toThrow(ORPCError)
		try {
			parseQuoteProposedSlotsForSend(fiveFutureSlots().slice(0, 4))
		} catch (error) {
			expect(error).toMatchObject({
				code: "BAD_REQUEST",
				message: `Quote must include exactly ${QUOTE_PROPOSED_SLOT_COUNT} proposed notarization times`,
			})
		}
	})

	it("rejects empty slot strings", () => {
		const slots = fiveFutureSlots()
		slots[2] = "   "
		expect(() => parseQuoteProposedSlotsForSend(slots)).toThrow(
			expect.objectContaining({
				code: "BAD_REQUEST",
				message: "Proposed time 3 is empty",
			})
		)
	})

	it("rejects invalid dates", () => {
		const slots = fiveFutureSlots()
		slots[0] = "not-a-date"
		expect(() => parseQuoteProposedSlotsForSend(slots)).toThrow(
			expect.objectContaining({
				code: "BAD_REQUEST",
				message: "Proposed time 1 is not a valid date",
			})
		)
	})

	it("rejects past or current times", () => {
		const slots = fiveFutureSlots()
		slots[1] = new Date(Date.now() - 60_000).toISOString()
		expect(() => parseQuoteProposedSlotsForSend(slots)).toThrow(
			expect.objectContaining({
				code: "BAD_REQUEST",
				message: "Proposed time 2 must be in the future",
			})
		)
	})

	it("rejects duplicate timestamps", () => {
		const slots = fiveFutureSlots()
		slots[4] = slots[0]!
		expect(() => parseQuoteProposedSlotsForSend(slots)).toThrow(
			expect.objectContaining({
				code: "BAD_REQUEST",
				message: "Each proposed time must be unique",
			})
		)
	})

	it("normalizes to ISO and sorts ascending", () => {
		const unsorted = [futureIso(5), futureIso(1), futureIso(4), futureIso(2), futureIso(3)]
		const parsed = parseQuoteProposedSlotsForSend(unsorted)
		expect(parsed).toHaveLength(5)
		for (let i = 1; i < parsed.length; i++) {
			expect(new Date(parsed[i]!).getTime()).toBeGreaterThan(new Date(parsed[i - 1]!).getTime())
		}
		expect(parsed.every(s => s === new Date(s).toISOString())).toBe(true)
	})
})

describe("resolveQuoteAppointmentPlaceholderSlot", () => {
	it("uses the earliest ENP-offered quote slot when present", () => {
		const later = futureIso(10)
		const earlier = futureIso(2)
		const result = resolveQuoteAppointmentPlaceholderSlot({
			quoteProposedSlots: [later, earlier],
			quoteScheduledAt: new Date(futureIso(20)),
			proposedSlots: [futureIso(1)],
		})
		expect(result.toISOString()).toBe(new Date(earlier).toISOString())
	})

	it("falls back to quoteScheduledAt when no offered slots", () => {
		const scheduled = new Date(futureIso(8))
		const result = resolveQuoteAppointmentPlaceholderSlot({
			quoteProposedSlots: [],
			quoteScheduledAt: scheduled,
			proposedSlots: null,
		})
		expect(result).toEqual(scheduled)
	})

	it("falls back to the first valid client proposed slot", () => {
		const clientSlot = futureIso(6)
		const result = resolveQuoteAppointmentPlaceholderSlot({
			quoteProposedSlots: null,
			quoteScheduledAt: null,
			proposedSlots: ["bad", clientSlot, futureIso(9)],
		})
		expect(result.toISOString()).toBe(new Date(clientSlot).toISOString())
	})

	it("falls back to the next whole hour when nothing else is available", () => {
		const before = Date.now()
		const result = resolveQuoteAppointmentPlaceholderSlot({
			quoteProposedSlots: [],
			quoteScheduledAt: null,
			proposedSlots: ["not-a-date"],
		})
		const after = Date.now()

		expect(result.getMinutes()).toBe(0)
		expect(result.getSeconds()).toBe(0)
		expect(result.getMilliseconds()).toBe(0)
		expect(result.getTime()).toBeGreaterThan(before)
		expect(result.getTime()).toBeLessThanOrEqual(after + 60 * 60 * 1000)
	})
})

describe("resolveAcceptedQuoteSlot", () => {
	it("auto-selects when exactly one offered slot exists", () => {
		const only = futureIso(3)
		const result = resolveAcceptedQuoteSlot({
			quoteProposedSlots: [only],
			quoteScheduledAt: null,
			proposedSlots: null,
		})
		expect(result.toISOString()).toBe(new Date(only).toISOString())
	})

	it("requires an explicit selection when multiple slots are offered", () => {
		expect(() =>
			resolveAcceptedQuoteSlot({
				quoteProposedSlots: [futureIso(2), futureIso(4)],
				quoteScheduledAt: null,
				proposedSlots: null,
			})
		).toThrow(
			expect.objectContaining({
				code: "BAD_REQUEST",
				message: "Select one of the proposed notarization times before accepting",
			})
		)
	})

	it("rejects an invalid selected time", () => {
		expect(() =>
			resolveAcceptedQuoteSlot(
				{
					quoteProposedSlots: [futureIso(2), futureIso(4)],
					quoteScheduledAt: null,
					proposedSlots: null,
				},
				"not-a-date"
			)
		).toThrow(
			expect.objectContaining({
				code: "BAD_REQUEST",
				message: "Invalid selected time",
			})
		)
	})

	it("rejects a selection that does not match an offered slot", () => {
		expect(() =>
			resolveAcceptedQuoteSlot(
				{
					quoteProposedSlots: [futureIso(2), futureIso(4)],
					quoteScheduledAt: null,
					proposedSlots: null,
				},
				futureIso(9)
			)
		).toThrow(
			expect.objectContaining({
				code: "BAD_REQUEST",
				message: "Selected time must be one of the options your notary proposed",
			})
		)
	})

	it("accepts a selected slot within the one-minute match window", () => {
		const offered = futureIso(5)
		const offeredMs = new Date(offered).getTime()
		const near = new Date(offeredMs + 30_000).toISOString()
		const result = resolveAcceptedQuoteSlot(
			{
				quoteProposedSlots: [offered, futureIso(8)],
				quoteScheduledAt: null,
				proposedSlots: null,
			},
			near
		)
		expect(result.toISOString()).toBe(new Date(offered).toISOString())
	})

	it("returns quoteScheduledAt when no offered slots exist", () => {
		const scheduled = new Date(futureIso(7))
		const result = resolveAcceptedQuoteSlot({
			quoteProposedSlots: [],
			quoteScheduledAt: scheduled,
			proposedSlots: null,
		})
		expect(result).toEqual(scheduled)
	})

	it("falls back via quoteSlotFallbackDate when nothing is scheduled", () => {
		const clientSlot = futureIso(4)
		const result = resolveAcceptedQuoteSlot({
			quoteProposedSlots: null,
			quoteScheduledAt: null,
			proposedSlots: [clientSlot],
		})
		expect(result.toISOString()).toBe(new Date(clientSlot).toISOString())
	})
})

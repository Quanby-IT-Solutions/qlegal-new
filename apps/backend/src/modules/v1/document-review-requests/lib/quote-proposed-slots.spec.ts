import {
	normalizeQuoteProposedSlots,
	parseConsultationScheduledAtForSend,
	parseQuoteProposedSlotsForSend,
	QUOTE_PROPOSED_SLOT_COUNT,
	requireFirmNotarizationQuoteSlots,
	resolveAcceptedQuoteSlot,
	resolveConsultationQuoteSchedule,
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
	it("keeps marketplace quotes instant when no slots are offered", () => {
		expect(parseQuoteProposedSlotsForSend()).toEqual([])
		expect(parseQuoteProposedSlotsForSend([])).toEqual([])
	})

	it("accepts unique future slots up to the firm offer cap", () => {
		const slots = [futureIso(1), futureIso(2), futureIso(3)]
		expect(parseQuoteProposedSlotsForSend(slots)).toEqual(slots)
		expect(QUOTE_PROPOSED_SLOT_COUNT).toBe(5)
	})

	it("rejects past or invalid slots", () => {
		expect(() =>
			parseQuoteProposedSlotsForSend([new Date(Date.now() - 60_000).toISOString()])
		).toThrow("Offered times must be in the future")
		expect(() => parseQuoteProposedSlotsForSend(["not-a-date"])).toThrow(
			"Each offered time must be a valid timestamp"
		)
	})

	it("allows firm quotes to rely on signer schedules instead of five legacy slots", () => {
		expect(requireFirmNotarizationQuoteSlots()).toEqual([])

		const signerSchedule = futureIso(1)
		expect(requireFirmNotarizationQuoteSlots([signerSchedule])).toEqual([signerSchedule])
	})
})

describe("resolveQuoteAppointmentPlaceholderSlot", () => {
	it("uses the first offered slot when present", () => {
		const first = futureIso(10)
		const result = resolveQuoteAppointmentPlaceholderSlot({
			quoteProposedSlots: [first, futureIso(12)],
			quoteScheduledAt: null,
			proposedSlots: [futureIso(1)],
		})
		expect(result.toISOString()).toBe(first)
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
	it("returns now when nothing is locked and no slots were offered", () => {
		const before = Date.now()
		const result = resolveAcceptedQuoteSlot({
			quoteProposedSlots: [],
			quoteScheduledAt: null,
			proposedSlots: null,
		})
		const after = Date.now()
		expect(result.getTime()).toBeGreaterThanOrEqual(before)
		expect(result.getTime()).toBeLessThanOrEqual(after)
	})

	it("requires the client to pick one of the offered times", () => {
		const first = futureIso(2)
		const second = futureIso(4)
		expect(
			resolveAcceptedQuoteSlot(
				{
					quoteProposedSlots: [first, second],
					quoteScheduledAt: null,
					proposedSlots: null,
				},
				second
			).toISOString()
		).toBe(second)

		expect(() =>
			resolveAcceptedQuoteSlot(
				{
					quoteProposedSlots: [first, second],
					quoteScheduledAt: null,
					proposedSlots: null,
				},
				null
			)
		).toThrow("Select one of the notary's offered meeting times")
	})
})

describe("parseConsultationScheduledAtForSend", () => {
	it("returns null when omitted", () => {
		expect(parseConsultationScheduledAtForSend()).toBeNull()
		expect(parseConsultationScheduledAtForSend("  ")).toBeNull()
	})

	it("accepts a future time", () => {
		const at = futureIso(3)
		expect(parseConsultationScheduledAtForSend(at)?.toISOString()).toBe(at)
	})

	it("rejects past or invalid times", () => {
		expect(() =>
			parseConsultationScheduledAtForSend(new Date(Date.now() - 60_000).toISOString())
		).toThrow("Consultation meeting time must be in the future")
		expect(() => parseConsultationScheduledAtForSend("nope")).toThrow(
			"Consultation meeting time must be a valid timestamp"
		)
	})
})

describe("resolveConsultationQuoteSchedule", () => {
	it("prefers the ENP-chosen consultation time over the client's request", () => {
		const enp = new Date(futureIso(5))
		const client = futureIso(2)
		expect(
			resolveConsultationQuoteSchedule({
				consultationScheduledAt: enp,
				quoteProposedSlots: [],
				clientProposedSlots: [client],
			})
		).toBe(enp.toISOString())
	})

	it("falls back to the client's requested time", () => {
		const client = futureIso(2)
		expect(
			resolveConsultationQuoteSchedule({
				consultationScheduledAt: null,
				quoteProposedSlots: [],
				clientProposedSlots: [client],
			})
		).toBe(client)
	})

	it("uses a legacy offered slot before the client's time", () => {
		const offered = futureIso(4)
		expect(
			resolveConsultationQuoteSchedule({
				consultationScheduledAt: null,
				quoteProposedSlots: [offered],
				clientProposedSlots: [futureIso(2)],
			})
		).toBe(offered)
	})
})
